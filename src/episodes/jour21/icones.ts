/** Icônes découpées à la main, dans l'ordre des lieux. Trait encre, aplats de la palette. */
const svg = (d: string) => `<svg viewBox="0 0 48 48" aria-hidden="true"><g stroke="#161c46" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${d}</g></svg>`;

export const ICONES = [
  svg('<path d="M11 23h26v17H11z" fill="#c9805a"/><path d="M5 26 24 7l19 18-5 3-14-13-14 14z" fill="#fff0de"/><path d="M21 31h7v9h-7z" fill="#1f5f78"/>'),
  svg('<circle cx="24" cy="24" r="18" fill="#43285f"/><circle cx="24" cy="24" r="7" fill="#ffc152"/><path d="M12 20a13 13 0 0 1 8-8" fill="none" stroke="#a6ebe6"/>'),
  svg('<path d="M18 30h12l3 11H15z" fill="#8a86a8"/><path d="M17 20h14v10H17z" fill="#ffc152"/><path d="M8 21c8-2 11-6 16-13 5 7 8 11 16 13l-3 3H11z" fill="#a9a3bd"/>'),
  svg('<path d="M24 43 7 13c11-8 23-8 34 0z" fill="#ffc152"/><path d="M5 15C16 5 32 5 43 15l-4 4c-9-7-21-7-30 0z" fill="#c9694a"/><circle cx="20" cy="24" r="3" fill="#b8283a"/><circle cx="28" cy="28" r="3" fill="#b8283a"/>'),
  svg('<path d="M6 16h9l3-6h12l3 6h9v24H6z" fill="#43285f"/><path d="M6 16h36v6H6z" fill="#f0dcb4"/><circle cx="24" cy="28" r="9" fill="#2c8c9c"/><path d="M20 26a5 5 0 0 1 4-3" fill="none" stroke="#fff0de"/>'),
  svg('<path d="M33 22h4a6 6 0 0 1 0 12h-5" fill="none" stroke-width="5"/><path d="M8 19h26l-3 20H12z" fill="#fff0de"/><path d="M8 19h26l-1 5H9z" fill="#7d4630"/><path d="M17 13c-3-3 3-4 0-8M25 13c-3-3 3-4 0-8" fill="none" stroke="#fff0de"/>'),
];
export const PATTE =
  '<svg viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="32" cy="43" rx="14" ry="11"/><ellipse cx="12" cy="27" rx="5.5" ry="7.5"/><ellipse cx="25" cy="15" rx="5.5" ry="7.5"/><ellipse cx="39" cy="15" rx="5.5" ry="7.5"/><ellipse cx="52" cy="27" rx="5.5" ry="7.5"/></svg>';
