// Night silhouettes of trains, side view, facing right: dark bodies, warm lit windows, a headlight beam.
// viewBox 0 0 150 30: body spans x 0–120, the beam x 116–150.
(function () {
  const beam = (id, x = 116, y = 22) => `
    <defs><linearGradient id="${id}" x1="0" x2="1"><stop offset="0" stop-color="#fff3d6" stop-opacity=".55"/><stop offset="1" stop-color="#fff3d6" stop-opacity="0"/></linearGradient></defs>
    <path class="beam" d="M${x} ${y - .8}L150 ${y - 8}V${y + 7}L${x} ${y + .8}Z" fill="url(#${id})"/>`;
  const windows = (xs, y, w, h, lit = 'all') => xs.map((x, i) =>
    `<rect class="${lit === 'all' || lit.includes(i) ? 'win' : 'win off'}" x="${x}" y="${y}" width="${w}" height="${h}" fill="${lit === 'all' || lit.includes(i) ? '#f1d39c' : '#2a3650'}" opacity="${lit === 'all' || lit.includes(i) ? .62 : 1}"/>`).join('');

  window.TRAIN_MODELS = {
    intercity: {
      label: 'Інтерсіті',
      svg: `<svg viewBox="0 0 150 30" class="model intercity">${beam('bmI')}
        <path d="M2 9.2h84c14 0 24 5 31 11.8l1 4H2z" fill="#18233a"/>
        <path d="M2 9.2h84c6 0 11 .9 15.5 2.4" stroke="#b9c7dd" stroke-opacity=".35" stroke-width=".8" fill="none"/>
        <rect x="2" y="21.6" width="114" height="3.4" fill="#0d1524"/>
        <path d="M2 19.4h112" stroke="#3a5a8c" stroke-width=".7"/>
        ${windows([6, 17, 28, 39, 50, 61, 72], 12.4, 9.4, 3.4)}
        <path d="M30.5 11v10M64 11v10" stroke="#0d1524" stroke-width=".9"/>
        <path d="M90 11.3c7 .8 13.5 4 18.5 8.3H90z" fill="#26375a"/>
        <circle cx="116.2" cy="22" r="1.1" fill="#fffaf0" class="headlight"/>
        <g fill="#080d18">${[10, 20, 78, 88].map(x => `<rect x="${x}" y="25" width="7" height="2.4" rx="1"/>`).join('')}</g>
      </svg>`,
    },
    classic: {
      label: 'Старий потяг',
      svg: `<svg viewBox="0 0 150 30" class="model classic">${beam('bmC')}
        <path d="M84 3.6l5 3.4 5-3.4M85.5 7h7" stroke="#55657f" stroke-width=".7" fill="none"/>
        <rect x="2" y="9.6" width="31" height="14.6" fill="#1b2d4c"/>
        <rect x="35" y="9.6" width="31" height="14.6" fill="#1b2d4c"/>
        <path d="M2 9.6h31M35 9.6h31" stroke="#b9c7dd" stroke-opacity=".3" stroke-width=".8"/>
        <path d="M2 19.6h31M35 19.6h31" stroke="#c9b98e" stroke-opacity=".35" stroke-width=".8"/>
        ${windows([5, 11, 17, 23], 12, 4, 3.6, [0, 2, 3])}
        ${windows([38, 44, 50, 56], 12, 4, 3.6, [1, 2])}
        <rect x="68" y="7.4" width="49" height="16.8" rx="1.4" fill="#16253f"/>
        <path d="M68 7.4h49" stroke="#b9c7dd" stroke-opacity=".3" stroke-width=".8"/>
        <path d="M68 19.6h49" stroke="#c9b98e" stroke-opacity=".35" stroke-width=".8"/>
        <rect x="108" y="10.4" width="6.5" height="4.4" fill="#2c3e60"/>
        <rect x="72" y="10.4" width="4.5" height="4.4" fill="#f1d39c" opacity=".5"/>
        <circle cx="116.4" cy="21.4" r="1.1" fill="#fffaf0" class="headlight"/>
        <g fill="#080d18">${[6, 24, 39, 57, 72, 86, 98, 110].map(x => `<rect x="${x}" y="24.2" width="5.5" height="2.8" rx="1.2"/>`).join('')}</g>
      </svg>`,
    },
    steam: {
      label: 'Паровоз',
      svg: `<svg viewBox="0 0 150 30" class="model steam">${beam('bmS', 111.5, 16)}
        <defs>
          <filter id="smB" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.4"/></filter>
          <radialGradient id="fireS"><stop offset="0" stop-color="#ff8a3d" stop-opacity=".85"/><stop offset="1" stop-color="#ff5a2a" stop-opacity="0"/></radialGradient>
        </defs>
        <g class="smoke" fill="#9aa9c2" filter="url(#smB)" opacity=".55"><circle cx="96" cy="5" r="3.2"/><circle cx="88" cy="3.6" r="2.8"/><circle cx="80" cy="3" r="2.4"/></g>
        <rect x="2" y="13" width="28" height="11.4" rx="1" fill="#121b2d"/>
        <path d="M2 13h28" stroke="#b9c7dd" stroke-opacity=".3" stroke-width=".8"/>
        <rect x="35" y="6.4" width="20" height="18" fill="#101828"/>
        <rect x="33.5" y="5" width="23" height="2.2" fill="#0b111d"/>
        <rect x="39" y="9.2" width="6.5" height="5" fill="#f1c58a" opacity=".55"/>
        <ellipse class="fire" cx="47" cy="23" rx="7" ry="3.4" fill="url(#fireS)"/>
        <rect x="55" y="12" width="55" height="11" rx="5.5" fill="#121b2d"/>
        <path d="M60 12h45" stroke="#b9c7dd" stroke-opacity=".3" stroke-width=".8"/>
        <rect x="93" y="5.6" width="4.6" height="7" fill="#0b111d"/>
        <rect x="78" y="8.4" width="6" height="4" rx="2" fill="#0b111d"/>
        <path d="M110 21l6.5 5.2h-8z" fill="#16233a"/>
        <circle cx="111.5" cy="16" r="1.2" fill="#fffaf0" class="headlight"/>
        <g fill="#080d18" stroke="#33445f" stroke-width=".6"><circle cx="64" cy="25.4" r="4"/><circle cx="74.5" cy="25.4" r="4"/><circle cx="85" cy="25.4" r="4"/></g>
        <path d="M64 25.4h21" stroke="#4a5b78" stroke-width=".8"/>
        <g fill="#080d18"><circle cx="9" cy="26.2" r="2.3"/><circle cx="23" cy="26.2" r="2.3"/><circle cx="101" cy="26.4" r="2.2"/></g>
      </svg>`,
    },
  };
})();
