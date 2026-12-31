export const googleIdentities = new Map([
  ['qa-google-owner-credential', { id: '2c080675-a095-44f5-a194-996d32e98b52', sub: '100000000000000000001', email: 'dueno-google@gmail.com', name: 'Dueño Google' }],
  ['qa-google-admin-credential', { id: '978e1110-3db5-4eb4-a52a-3d91b2826f65', sub: '100000000000000000002', email: 'admin-aura-qa@gmail.com', name: 'Admin QA' }],
  ['qa-google-customer-credential', { id: 'd9b8d6a9-9594-4f52-a3a2-81562254ee0c', sub: '100000000000000000003', email: 'cliente-aura-qa@gmail.com', name: 'Cliente Google' }],
  ['qa-unconfirmed-google-credential', { id: '14d59436-4549-4287-af94-3a9dae4e243e', sub: '100000000000000000004', email: 'sin-confirmar@gmail.com', name: 'Sin confirmar', unconfirmed: true }],
  ['qa-unverified-google-email-credential', { id: 'b020d177-44a7-440f-8139-51b9e0f2bac0', sub: '100000000000000000005', email: 'no-verificado@gmail.com', name: 'Google sin verificar', unverifiedGoogleEmail: true }],
  ['qa-password-auth-credential', { id: 'aa2645ef-8df1-4544-a2e7-b19c6013ee77', sub: 'qa-password', email: 'clave@gmail.com', name: 'Solo contraseña', provider: 'email' }],
  ['qa-changed-metadata-credential', { id: '9bb2733b-875b-469b-98db-6314ffa216be', sub: 'qa-metadata', email: 'metadata@gmail.com', name: 'Solo contraseña', provider: 'email', userProvider: 'google' }],
]);
