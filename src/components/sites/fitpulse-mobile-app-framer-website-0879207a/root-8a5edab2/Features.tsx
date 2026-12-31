import React, { useEffect, useRef } from 'react';
import { Bell, Check, Coffee, Gift, Layers, LockKeyhole, QrCode, Store, Ticket, Users } from 'lucide-react';
import cafe from '../../../../assets/images/rubro_cafeteria_bar_1798652012082.jpg';
import cappuccino from '../../../../assets/images/reward_cappuccino_1798573003601.jpg';
import coldBrew from '../../../../assets/images/reward_cold_brew_1798573005061.jpg';
import cake from '../../../../assets/images/reward_coffee_cake_1798573005216.jpg';
import brunch from '../../../../assets/images/reward_brunch_two_1798573005274.jpg';
import './Features.css';

const rewards = [
  { title: 'Capuchino', photo: cappuccino, points: 30 },
  { title: 'Cold brew', photo: coldBrew, points: 45 },
  { title: 'Porción de torta', photo: cake, points: 60 },
  { title: 'Brunch para dos', photo: brunch, points: 100 },
];

export function Features({ onRegister }: { onRegister: () => void }) {
  const grid = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!grid.current || !window.IntersectionObserver || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('ap-f-show');
        observer.unobserve(entry.target);
      }
    });
    for (const block of grid.current.children) observer.observe(block);
    return () => observer.disconnect();
  }, []);

  return (
    <section id="landing-capacidades" className="ap-section ap-features" aria-labelledby="ap-features-title">
      <div className="ap-wrap">
        <div className="ap-intro">
          <span className="ap-tag"><Layers aria-hidden="true" /> Funciones</span>
          <h2 className="ap-title" id="ap-features-title">Todo tu programa en un solo lugar</h2>
          <p>Desde la primera compra hasta el canje, tú y tus clientes ven cómo se acumulan los puntos.</p>
        </div>
        <div className="ap-f-grid" ref={grid}>
          <article>
            <h3>Tarjeta digital</h3>
            <p>Cada cliente ve sus visitas, sus puntos y cuánto le falta para su próximo premio.</p>
            <div aria-hidden="true" className="ap-f-art ap-f-card">
              <div className="ap-f-wide ap-f-brown">
                <span className="ap-f-line">Café Origen <Coffee /></span>
                <span className="ap-f-line"><strong className="ap-f-dots">27 / 30</strong> puntos</span>
              </div>
              <div className="ap-f-blue"><span>Visitas</span><b>4</b></div>
              <div className="ap-f-next"><span><Gift /> Capuchino</span></div>
            </div>
          </article>
          <article>
            <h3>Control de caja</h3>
            <p>Busca al cliente por código o teléfono. Ingresa el monto y la caja calcula los puntos.</p>
            <div aria-hidden="true" className="ap-f-art ap-f-cash">
              <div className="ap-f-blue">Compra<b>S/ 25</b></div>
              <div className="ap-f-blue">Puntos ganados<b>+5</b></div>
              <div className="ap-f-blue ap-f-wide">
                <span className="ap-f-line">Saldo de Camila <Check /></span>
                <div className="ap-f-balance"><span>Antes<b>22</b></span><span>Compra<b>+5</b></span><span>Ahora<b>27</b></span></div>
                <div className="ap-f-track"><i /></div>
              </div>
            </div>
          </article>
          <article>
            <h3>Reserva con QR</h3>
            <p>Lanza una promoción con cupos. El cliente reserva desde su celular y muestra el QR en caja.</p>
            <div aria-hidden="true" className="ap-f-art ap-f-promo">
              <div className="ap-f-wide ap-f-brown">
                <img src={coldBrew} alt="" loading="lazy" />
                <span>Promoción de hoy</span><b>2×1 en latte</b>
              </div>
              <div className="ap-f-brown">6 de 20 cupos reservados<div className="ap-f-track"><i /></div></div>
              <div className="ap-f-brown"><QrCode /></div>
            </div>
          </article>
          <article className="ap-f-rewards">
            <div>
              <h3>Premios a tu medida</h3>
              <p>Empieza con cuatro premios según tu rubro. Elige qué regalar y cuántos puntos necesita cada cliente para canjearlo.</p>
              <button type="button" className="ap-button" onClick={onRegister}>Crear mi negocio gratis</button>
            </div>
            <div className="ap-f-art ap-f-catalog" aria-hidden="true">
              <div className="ap-f-red">
                <span className="ap-f-line">Café Origen <Gift /></span>
                <b>Mis premios</b>
                {rewards.map(({ title, photo, points }) => (
                  <div className="ap-f-reward" key={title}>
                    <img src={photo} alt="" loading="lazy" />{title}<span>{points} pts</span>
                  </div>
                ))}
              </div>
              <div className="ap-f-red">
                <span className="ap-f-line">Tu progreso <span>27 de 30 puntos</span></span>
                <div className="ap-f-stamps">{[5, 10, 15, 20, 25, 30].map(n => <span key={n}>{n}</span>)}</div>
              </div>
              <div className="ap-f-red">Próximo premio<b>Capuchino</b><div className="ap-f-track"><i /></div></div>
              <div><img src={cappuccino} alt="" loading="lazy" /></div>
            </div>
          </article>
          <article className="ap-f-branches">
            <h3>Sucursales y equipo</h3>
            <p>Con Multi-sucursal, protege cada caja con una clave y asigna un PIN a cada cajero.</p>
            <div className="ap-f-art ap-f-branch-art" aria-hidden="true">
              <div>
                <img src={cafe} alt="" loading="lazy" />
                <span className="ap-f-line"><Store /> Local principal <Check /></span>
              </div>
              <div className="ap-f-purple">
                <span className="ap-f-line">Caja 01 <LockKeyhole /></span>
                <Users /><span>PIN del cajero</span><b>••••</b>
              </div>
            </div>
          </article>
          <article className="ap-f-alerts">
            <h3>Avisos en tiempo real</h3>
            <p>Desde el plan Negocio, la caja recibe solicitudes de canje y el cliente ve la confirmación en su celular.</p>
            <div className="ap-f-art ap-f-events" aria-hidden="true">
              <div className="ap-f-wide"><span className="ap-f-line">Notificaciones <Bell /></span><b>Canje solicitado</b>Camila pidió un capuchino</div>
              <div><Ticket /><span>30 puntos</span></div>
              <div><Check /><span>Canje aprobado</span></div>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
