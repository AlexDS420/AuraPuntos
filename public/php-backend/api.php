<?php
/**
 * AuraPuntos — Backend de produccion PHP 7.4+ / 8.x (sin MySQL obligatorio).
 * Incluye:
 *  - Configuracion unica de PIN administrador con password_hash (Argon2id/Bcrypt).
 *  - Sesiones por token Bearer aleatorio (256 bits) con vencimiento de 12 horas.
 *  - Endpoints publicos aislados para clientes QR (sin exponer otros clientes).
 *  - Endpoints protegidos para caja, CRM, ajustes, reversiones y exportacion CSV.
 *  - Escrituras atomicas con bloqueo exclusivo (flock) y /data protegido por .htaccess.
 */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: strict-origin-when-cross-origin');

// Lista de origenes permitidos en produccion (agrega tu dominio exacto si usas subdominios)
$ALLOWED_ORIGINS = [
    (isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on' ? 'https' : 'http') . '://' . ($_SERVER['HTTP_HOST'] ?? ''),
];

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && in_array($origin, $ALLOWED_ORIGINS, true)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
}
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$DATA_DIR = __DIR__ . '/data';
$STORE_FILE = $DATA_DIR . '/store.json';
$AUTH_FILE = $DATA_DIR . '/auth.json';
$SESSIONS_FILE = $DATA_DIR . '/sessions.json';
$RATE_FILE = $DATA_DIR . '/ratelimit.json';

if (!is_dir($DATA_DIR)) {
    mkdir($DATA_DIR, 0750, true);
}

$dataHtaccess = $DATA_DIR . '/.htaccess';
if (!file_exists($dataHtaccess)) {
    file_put_contents($dataHtaccess, "Require all denied\n");
}

function read_json_file(string $file, array $fallback = []): array {
    if (!file_exists($file)) {
        return $fallback;
    }
    $fp = fopen($file, 'rb');
    if (!$fp) {
        return $fallback;
    }
    flock($fp, LOCK_SH);
    $raw = stream_get_contents($fp);
    flock($fp, LOCK_UN);
    fclose($fp);
    $decoded = json_decode($raw ?: '', true);
    return is_array($decoded) ? $decoded : $fallback;
}

function with_locked_json(string $file, array $fallback, callable $mutator): array {
    $fp = fopen($file, 'c+b');
    if (!$fp) {
        respond(['ok' => false, 'error' => 'No se pudo abrir el almacenamiento local.'], 500);
    }
    if (!flock($fp, LOCK_EX)) {
        fclose($fp);
        respond(['ok' => false, 'error' => 'Almacenamiento ocupado, intenta de nuevo.'], 503);
    }
    $raw = stream_get_contents($fp);
    $current = json_decode($raw ?: '', true);
    if (!is_array($current)) {
        $current = $fallback;
    }
    $result = $mutator($current);
    $next = $result['data'] ?? $current;
    ftruncate($fp, 0);
    rewind($fp);
    $encoded = json_encode($next, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    fwrite($fp, $encoded !== false ? $encoded : '{}');
    fflush($fp);
    flock($fp, LOCK_UN);
    fclose($fp);
    return $result;
}

function respond(array $payload, int $status = 200): void {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

function read_body(): array {
    $raw = file_get_contents('php://input');
    $decoded = json_decode($raw ?: '', true);
    return is_array($decoded) ? $decoded : [];
}

function get_bearer_token(): string {
    $auth = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (preg_match('/^Bearer\s+([a-f0-9]{64})$/i', trim($auth), $matches)) {
        return $matches[1];
    }
    return '';
}

function require_staff_session(string $sessionsFile): string {
    $token = get_bearer_token();
    if ($token === '') {
        respond(['ok' => false, 'error' => 'Inicia sesion con tu PIN de equipo.'], 401);
    }
    $tokenHash = hash('sha256', $token);
    $now = time();
    $res = with_locked_json($sessionsFile, ['tokens' => []], function (array $db) use ($tokenHash, $now) {
        $tokens = $db['tokens'] ?? [];
        foreach ($tokens as $hash => $exp) {
            if ($exp < $now) {
                unset($tokens[$hash]);
            }
        }
        $db['tokens'] = $tokens;
        return ['data' => $db, 'valid' => isset($tokens[$tokenHash]) && $tokens[$tokenHash] >= $now];
    });
    if (!$res['valid']) {
        respond(['ok' => false, 'error' => 'Tu sesion vencio. Ingresa tu PIN nuevamente.'], 401);
    }
    return $tokenHash;
}

function check_rate_limit(string $rateFile, string $bucket, int $maxHits = 20, int $windowSec = 60): void {
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    $key = hash('sha256', $bucket . '|' . $ip);
    $now = time();
    $res = with_locked_json($rateFile, [], function (array $db) use ($key, $now, $maxHits, $windowSec) {
        $entry = $db[$key] ?? ['count' => 0, 'reset' => $now + $windowSec];
        if ($entry['reset'] < $now) {
            $entry = ['count' => 0, 'reset' => $now + $windowSec];
        }
        $entry['count']++;
        $db[$key] = $entry;
        return ['data' => $db, 'blocked' => $entry['count'] > $maxHits];
    });
    if ($res['blocked']) {
        respond(['ok' => false, 'error' => 'Demasiados intentos. Espera un minuto.'], 429);
    }
}

function clean_digits(string $phone): string {
    return preg_replace('/[^\d]/', '', $phone) ?? '';
}

function default_store(): array {
    return [
        'config' => [
            'name' => 'Mi Negocio',
            'type' => 'Café',
            'currencySymbol' => '$',
            'currencyCode' => 'COP',
            'spendPerPoint' => 1000,
            'welcomePoints' => 5,
            'doublePointsActive' => false,
            'theme' => 'bosque',
            'rewardReservePercent' => 5,
            'requirePinInCashier' => true,
            'qrBaseUrl' => (isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on' ? 'https' : 'http') . '://' . ($_SERVER['HTTP_HOST'] ?? 'tu-dominio.com'),
        ],
        'members' => [],
        'rewards' => [],
        'transactions' => [],
        'redemptions' => [],
        'monthlyHistory' => [],
    ];
}

function next_member_code(array $members): string {
    $used = [];
    foreach ($members as $m) {
        $used[$m['cardLastFour'] ?? ''] = true;
    }
    $n = 800 + count($members) * 17;
    while (isset($used[str_pad(substr((string)$n, -4), 4, '0', STR_PAD_LEFT)])) {
        $n += 13;
    }
    $last = str_pad(substr((string)$n, -4), 4, '0', STR_PAD_LEFT);
    return 'AP-' . $last;
}

function find_member_index(array $members, string $id): int {
    foreach ($members as $i => $m) {
        if (($m['id'] ?? '') === $id) return $i;
    }
    return -1;
}

$action = $_GET['action'] ?? 'ping';
$method = $_SERVER['REQUEST_METHOD'];

if ($action === 'ping') {
    $auth = read_json_file($AUTH_FILE, []);
    respond([
        'ok' => true,
        'phpVersion' => PHP_VERSION,
        'storageReady' => is_writable($DATA_DIR),
        'needsSetup' => empty($auth['pinHash']),
    ]);
}

// Configuracion inicial unica del PIN administrador
if ($action === 'setup_admin' && $method === 'POST') {
    check_rate_limit($RATE_FILE, 'setup', 10, 300);
    $body = read_body();
    $pin = trim((string)($body['pin'] ?? ''));
    if (!preg_match('/^\d{4,8}$/', $pin)) {
        respond(['ok' => false, 'error' => 'El PIN debe tener entre 4 y 8 digitos.'], 400);
    }
    $hash = password_hash($pin, PASSWORD_DEFAULT);
    $res = with_locked_json($AUTH_FILE, [], function (array $db) use ($hash) {
        if (!empty($db['pinHash'])) {
            return ['data' => $db, 'alreadySet' => true];
        }
        $db['pinHash'] = $hash;
        $db['createdAt'] = date(DATE_ATOM);
        return ['data' => $db, 'alreadySet' => false];
    });
    if ($res['alreadySet']) {
        respond(['ok' => false, 'error' => 'El PIN inicial ya fue configurado.'], 403);
    }
    // Crear sesion automaticamente
    $token = bin2hex(random_bytes(32));
    $tokenHash = hash('sha256', $token);
    with_locked_json($SESSIONS_FILE, ['tokens' => []], function (array $db) use ($tokenHash) {
        $db['tokens'][$tokenHash] = time() + 43200;
        return ['data' => $db];
    });
    respond(['ok' => true, 'token' => $token]);
}

if ($action === 'login' && $method === 'POST') {
    check_rate_limit($RATE_FILE, 'login', 12, 300);
    $body = read_body();
    $pin = trim((string)($body['pin'] ?? ''));
    $auth = read_json_file($AUTH_FILE, []);
    if (empty($auth['pinHash']) || !password_verify($pin, (string)$auth['pinHash'])) {
        respond(['ok' => false, 'error' => 'PIN incorrecto.'], 401);
    }
    $token = bin2hex(random_bytes(32));
    $tokenHash = hash('sha256', $token);
    with_locked_json($SESSIONS_FILE, ['tokens' => []], function (array $db) use ($tokenHash) {
        $now = time();
        foreach (($db['tokens'] ?? []) as $h => $exp) {
            if ($exp < $now) unset($db['tokens'][$h]);
        }
        $db['tokens'][$tokenHash] = $now + 43200;
        return ['data' => $db];
    });
    respond(['ok' => true, 'token' => $token]);
}

if ($action === 'logout' && $method === 'POST') {
    $token = get_bearer_token();
    if ($token !== '') {
        $tokenHash = hash('sha256', $token);
        with_locked_json($SESSIONS_FILE, ['tokens' => []], function (array $db) use ($tokenHash) {
            unset($db['tokens'][$tokenHash]);
            return ['data' => $db];
        });
    }
    respond(['ok' => true]);
}

// ---------- ENDPOINTS PUBLICOS PARA CLIENTES QR ----------

if ($action === 'public_card' && $method === 'GET') {
    $code = strtoupper(trim((string)($_GET['code'] ?? '')));
    if (!preg_match('/^[A-Z0-9\-]{3,20}$/', $code)) {
        respond(['ok' => false, 'error' => 'Codigo de tarjeta invalido.'], 400);
    }
    $store = read_json_file($STORE_FILE, default_store());
    $member = null;
    foreach (($store['members'] ?? []) as $m) {
        if (strtoupper((string)($m['code'] ?? '')) === $code) {
            $member = [
                'id' => $m['id'],
                'code' => $m['code'],
                'cardLastFour' => $m['cardLastFour'],
                'name' => $m['name'],
                'points' => (int)$m['points'],
                'visits' => (int)$m['visits'],
                'checkedIn' => (bool)$m['checkedIn'],
            ];
            break;
        }
    }
    if ($member === null) {
        respond(['ok' => false, 'error' => 'Tarjeta no encontrada.'], 404);
    }
    $activeRewards = array_values(array_filter($store['rewards'] ?? [], fn($r) => !empty($r['active'])));
    $pending = array_values(array_filter($store['redemptions'] ?? [], fn($r) => ($r['memberId'] ?? '') === $member['id'] && ($r['status'] ?? '') === 'pending'));
    $history = array_slice(array_values(array_filter($store['transactions'] ?? [], fn($t) => ($t['memberId'] ?? '') === $member['id'])), 0, 10);
    respond([
        'ok' => true,
        'config' => [
            'name' => $store['config']['name'] ?? 'Mi Negocio',
            'type' => $store['config']['type'] ?? 'Café',
            'currencySymbol' => $store['config']['currencySymbol'] ?? '$',
            'spendPerPoint' => (int)($store['config']['spendPerPoint'] ?? 1000),
            'doublePointsActive' => (bool)($store['config']['doublePointsActive'] ?? false),
            'theme' => $store['config']['theme'] ?? 'bosque',
        ],
        'member' => $member,
        'rewards' => $activeRewards,
        'pendingRedemptions' => $pending,
        'history' => $history,
    ]);
}

if ($action === 'register' && $method === 'POST') {
    check_rate_limit($RATE_FILE, 'register', 15, 300);
    $body = read_body();
    $name = trim((string)($body['name'] ?? ''));
    $phone = trim((string)($body['phone'] ?? ''));
    $email = trim((string)($body['email'] ?? ''));
    $birthday = trim((string)($body['birthday'] ?? ''));
    $optIn = !empty($body['whatsappOptIn']);
    $digits = clean_digits($phone);

    if (mb_strlen($name) < 2 || strlen($digits) < 7) {
        respond(['ok' => false, 'error' => 'Nombre y numero de WhatsApp validos son obligatorios.'], 400);
    }
    if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        respond(['ok' => false, 'error' => 'Correo electronico no valido.'], 400);
    }

    $res = with_locked_json($STORE_FILE, default_store(), function (array $store) use ($name, $phone, $email, $birthday, $optIn, $digits) {
        foreach (($store['members'] ?? []) as $existing) {
            if (clean_digits((string)($existing['phone'] ?? '')) === $digits) {
                return ['data' => $store, 'error' => 'Ya existe una tarjeta registrada con este WhatsApp.'];
            }
        }
        $code = next_member_code($store['members'] ?? []);
        $lastFour = substr($code, -4);
        $now = date(DATE_ATOM);
        $welcome = max(0, (int)($store['config']['welcomePoints'] ?? 0));
        $member = [
            'id' => 'mem-' . bin2hex(random_bytes(6)),
            'code' => $code,
            'cardLastFour' => $lastFour,
            'name' => $name,
            'phone' => $phone,
            'email' => $email !== '' ? $email : null,
            'birthday' => $birthday !== '' ? $birthday : null,
            'points' => $welcome,
            'totalEarned' => $welcome,
            'totalSpent' => 0,
            'visits' => 1,
            'checkedIn' => true,
            'checkedInAt' => $now,
            'whatsappOptIn' => $optIn,
            'joinedAt' => $now,
            'lastVisitAt' => $now,
        ];
        array_unshift($store['members'], $member);
        if ($welcome > 0) {
            array_unshift($store['transactions'], [
                'id' => 'tx-' . bin2hex(random_bytes(6)),
                'memberId' => $member['id'],
                'memberName' => $member['name'],
                'type' => 'welcome',
                'amountSpent' => 0,
                'pointsDelta' => $welcome,
                'note' => 'Regalo de bienvenida',
                'createdAt' => $now,
            ]);
        }
        return ['data' => $store, 'member' => $member];
    });
    if (isset($res['error'])) {
        respond(['ok' => false, 'error' => $res['error']], 409);
    }
    respond(['ok' => true, 'cardCode' => $res['member']['code']]);
}

if ($action === 'checkin' && $method === 'POST') {
    check_rate_limit($RATE_FILE, 'checkin', 30, 60);
    $body = read_body();
    $code = strtoupper(trim((string)($body['code'] ?? '')));
    $checkedIn = !empty($body['checkedIn']);
    $res = with_locked_json($STORE_FILE, default_store(), function (array $store) use ($code, $checkedIn) {
        $found = false;
        foreach ($store['members'] as &$m) {
            if (strtoupper((string)($m['code'] ?? '')) === $code) {
                $m['checkedIn'] = $checkedIn;
                $m['checkedInAt'] = $checkedIn ? date(DATE_ATOM) : null;
                $found = true;
                break;
            }
        }
        return ['data' => $store, 'found' => $found];
    });
    if (!$res['found']) {
        respond(['ok' => false, 'error' => 'Tarjeta no encontrada.'], 404);
    }
    respond(['ok' => true]);
}

if ($action === 'request_reward' && $method === 'POST') {
    check_rate_limit($RATE_FILE, 'request_reward', 20, 60);
    $body = read_body();
    $code = strtoupper(trim((string)($body['code'] ?? '')));
    $rewardId = trim((string)($body['rewardId'] ?? ''));

    $res = with_locked_json($STORE_FILE, default_store(), function (array $store) use ($code, $rewardId) {
        $member = null;
        foreach ($store['members'] as $m) {
            if (strtoupper((string)$m['code']) === $code) { $member = $m; break; }
        }
        $reward = null;
        foreach ($store['rewards'] as $r) {
            if (($r['id'] ?? '') === $rewardId && !empty($r['active'])) { $reward = $r; break; }
        }
        if (!$member || !$reward) {
            return ['data' => $store, 'error' => 'Tarjeta o premio invalido.'];
        }
        $reserved = 0;
        foreach ($store['redemptions'] as $req) {
            if ($req['memberId'] === $member['id'] && $req['status'] === 'pending') {
                $reserved += (int)$req['pointsCost'];
            }
        }
        if ((int)$member['points'] - $reserved < (int)$reward['pointsCost']) {
            return ['data' => $store, 'error' => 'Saldo insuficiente o puntos reservados en otro canje.'];
        }
        $request = [
            'id' => 'red-' . bin2hex(random_bytes(6)),
            'memberId' => $member['id'],
            'memberName' => $member['name'],
            'rewardId' => $reward['id'],
            'rewardName' => $reward['name'],
            'pointsCost' => (int)$reward['pointsCost'],
            'status' => 'pending',
            'createdAt' => date(DATE_ATOM),
        ];
        array_unshift($store['redemptions'], $request);
        return ['data' => $store, 'request' => $request];
    });
    if (isset($res['error'])) {
        respond(['ok' => false, 'error' => $res['error']], 400);
    }
    respond(['ok' => true, 'request' => $res['request']]);
}

// ---------- ENDPOINTS PROTEGIDOS DE EQUIPO / ADMIN ----------

require_staff_session($SESSIONS_FILE);

if ($action === 'admin_state' && $method === 'GET') {
    $store = read_json_file($STORE_FILE, default_store());
    respond(['ok' => true, 'state' => $store]);
}

if ($action === 'import_state' && $method === 'POST') {
    $body = read_body();
    if (!isset($body['state']) || !is_array($body['state'])) {
        respond(['ok' => false, 'error' => 'Datos invalidos.'], 400);
    }
    $state = $body['state'];
    unset($state['config']['cashierPin']);
    with_locked_json($STORE_FILE, default_store(), function () use ($state) {
        return ['data' => $state];
    });
    respond(['ok' => true, 'savedAt' => date(DATE_ATOM)]);
}

if ($action === 'award_points' && $method === 'POST') {
    $body = read_body();
    $memberId = trim((string)($body['memberId'] ?? ''));
    $amount = (int)($body['amountSpent'] ?? 0);
    $note = trim((string)($body['note'] ?? 'Compra en mostrador'));
    if ($amount <= 0) {
        respond(['ok' => false, 'error' => 'Monto invalido.'], 400);
    }
    $res = with_locked_json($STORE_FILE, default_store(), function (array $store) use ($memberId, $amount, $note) {
        $idx = find_member_index($store['members'], $memberId);
        if ($idx < 0) return ['data' => $store, 'error' => 'Cliente no encontrado.'];
        $rate = max(1, (int)($store['config']['spendPerPoint'] ?? 1000));
        $base = intdiv($amount, $rate);
        $pts = !empty($store['config']['doublePointsActive']) ? $base * 2 : $base;
        if ($pts <= 0) return ['data' => $store, 'error' => 'El monto no alcanza para sumar 1 punto.'];
        $now = date(DATE_ATOM);
        $store['members'][$idx]['points'] += $pts;
        $store['members'][$idx]['totalEarned'] += $pts;
        $store['members'][$idx]['totalSpent'] += $amount;
        $store['members'][$idx]['visits'] += 1;
        $store['members'][$idx]['checkedIn'] = false;
        $store['members'][$idx]['checkedInAt'] = null;
        $store['members'][$idx]['lastVisitAt'] = $now;
        array_unshift($store['transactions'], [
            'id' => 'tx-' . bin2hex(random_bytes(6)),
            'memberId' => $memberId,
            'memberName' => $store['members'][$idx]['name'],
            'type' => 'earn',
            'amountSpent' => $amount,
            'pointsDelta' => $pts,
            'note' => !empty($store['config']['doublePointsActive']) ? "$note (Puntos dobles)" : $note,
            'createdAt' => $now,
        ]);
        return ['data' => $store, 'pointsEarned' => $pts];
    });
    if (isset($res['error'])) respond(['ok' => false, 'error' => $res['error']], 400);
    respond(['ok' => true, 'pointsEarned' => $res['pointsEarned']]);
}

if ($action === 'resolve_redemption' && $method === 'POST') {
    $body = read_body();
    $requestId = trim((string)($body['requestId'] ?? ''));
    $decision = ($body['decision'] ?? '') === 'approved' ? 'approved' : 'rejected';
    $res = with_locked_json($STORE_FILE, default_store(), function (array $store) use ($requestId, $decision) {
        foreach ($store['redemptions'] as &$req) {
            if (($req['id'] ?? '') !== $requestId || ($req['status'] ?? '') !== 'pending') continue;
            $now = date(DATE_ATOM);
            if ($decision === 'rejected') {
                $req['status'] = 'rejected';
                $req['resolvedAt'] = $now;
                return ['data' => $store];
            }
            $idx = find_member_index($store['members'], (string)$req['memberId']);
            if ($idx < 0 || (int)$store['members'][$idx]['points'] < (int)$req['pointsCost']) {
                return ['data' => $store, 'error' => 'Saldo insuficiente para aprobar este canje.'];
            }
            $store['members'][$idx]['points'] -= (int)$req['pointsCost'];
            $store['members'][$idx]['lastVisitAt'] = $now;
            $req['status'] = 'approved';
            $req['resolvedAt'] = $now;
            array_unshift($store['transactions'], [
                'id' => 'tx-' . bin2hex(random_bytes(6)),
                'memberId' => $req['memberId'],
                'memberName' => $req['memberName'],
                'type' => 'redeem',
                'amountSpent' => 0,
                'pointsDelta' => -(int)$req['pointsCost'],
                'note' => 'Canje: ' . $req['rewardName'],
                'createdAt' => $now,
            ]);
            return ['data' => $store];
        }
        return ['data' => $store, 'error' => 'Solicitud no encontrada o ya procesada.'];
    });
    if (isset($res['error'])) respond(['ok' => false, 'error' => $res['error']], 400);
    respond(['ok' => true]);
}

if ($action === 'export_csv' && $method === 'GET') {
    $store = read_json_file($STORE_FILE, default_store());
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="clientes-aurapuntos.csv"');
    $out = fopen('php://output', 'w');
    fputcsv($out, ['Codigo', 'Nombre', 'WhatsApp', 'Correo', 'Puntos', 'Visitas', 'Total Gastado']);
    foreach (($store['members'] ?? []) as $m) {
        fputcsv($out, [
            $m['code'] ?? '',
            $m['name'] ?? '',
            $m['phone'] ?? '',
            $m['email'] ?? '',
            $m['points'] ?? 0,
            $m['visits'] ?? 0,
            $m['totalSpent'] ?? 0,
        ]);
    }
    fclose($out);
    exit;
}

respond(['ok' => false, 'error' => 'Accion no reconocida.'], 404);
