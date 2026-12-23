/* Line icons drawn like the plotter draws: one pen, round ends, no fills.
   Use: <button data-i="open">Открыть</button> – the icon is put in front of the text by CSS (mask), so it survives
   button.textContent = '…'. Icon-only buttons: <button data-i="prev" aria-label="…"></button>. */
(function () {
  const GP = (globalThis.GP = globalThis.GP || {});
  // 24×24, stroke paths
  const I = {
    open: 'M3 7.5V18a1.5 1.5 0 0 0 1.5 1.5h15A1.5 1.5 0 0 0 21 18V9.5A1.5 1.5 0 0 0 19.5 8h-7.2l-2-2.5H4.5A1.5 1.5 0 0 0 3 7.5z',
    save: 'M12 4v10m0 0l-4-4m4 4l4-4M4.5 15v3a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-3',
    copy: 'M8.5 8.5V5.5A1.5 1.5 0 0 1 10 4h8.5A1.5 1.5 0 0 1 20 5.5V14a1.5 1.5 0 0 1-1.5 1.5h-3M5.5 8.5H14a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 14 20H5.5A1.5 1.5 0 0 1 4 18.5V10a1.5 1.5 0 0 1 1.5-1.5z',
    down: 'M6 9.5l6 6 6-6', up: 'M6 14.5l6-6 6 6', prev: 'M14.5 6l-6 6 6 6', next: 'M9.5 6l6 6-6 6',
    usb: 'M9 3.5h6v5H9zM7.5 8.5h9v5a4.5 4.5 0 0 1-9 0zM12 18v3',
    play: 'M7.5 5.2v13.6a.8.8 0 0 0 1.2.7l10.6-6.8a.8.8 0 0 0 0-1.4L8.7 4.5a.8.8 0 0 0-1.2.7z',
    pause: 'M8.5 5.5v13M15.5 5.5v13',
    stop: 'M6.5 6.5h11v11h-11z',
    resume: 'M5 5.5v13M9.5 6.2v11.6a.7.7 0 0 0 1.1.6l8.6-5.8a.7.7 0 0 0 0-1.2l-8.6-5.8a.7.7 0 0 0-1.1.6z',
    sim: 'M7.5 7.5h9v9h-9zM10 3.5v4M14 3.5v4M10 16.5v4M14 16.5v4M3.5 10h4M3.5 14h4M16.5 10h4M16.5 14h4',
    help: 'M9.2 9.2a2.9 2.9 0 1 1 4 2.7c-.8.4-1.2.9-1.2 1.8v.6M12 17.3v.2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
    phone: 'M8 2.8h8A1.5 1.5 0 0 1 17.5 4.3v15.4A1.5 1.5 0 0 1 16 21.2H8a1.5 1.5 0 0 1-1.5-1.5V4.3A1.5 1.5 0 0 1 8 2.8zM10.8 18.3h2.4',
    book: 'M12 6.5C10.3 5.2 7.6 4.6 4 4.8v13c3.6-.2 6.3.4 8 1.7 1.7-1.3 4.4-1.9 8-1.7v-13c-3.6-.2-6.3.4-8 1.7zM12 6.5v13',
    cube: 'M12 3.2l7.8 4.3v9L12 20.8l-7.8-4.3v-9zM4.2 7.5L12 11.8l7.8-4.3M12 11.8v9',
    fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
    frame: 'M4 4h3M10.5 4h3M17 4h3v3M20 10.5v3M20 17v3h-3M13.5 20h-3M7 20H4v-3M4 13.5v-3M4 7V4',
    sheet: 'M6.5 3.5h8l3.5 3.5v13.5h-11.5zM14.5 3.5V7H18M9 11h6M9 14h6M9 17h4',
    field: 'M7 3v14h14M3 7h14v14',
    updown: 'M8 4v14m0 0l-3-3m3 3l3-3M16 20V6m0 0l-3 3m3-3l3 3',
    pen: 'M4 20l1-4.2L15.6 5.2a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L8.2 19 4 20zM13.5 7.3l3.2 3.2',
    penup: 'M9 13l-4 4-.8 3.8 3.8-.8 4-4M9 13l3 3M14 4.5v7m0-7l-3 3m3-3l3 3',
    pendown: 'M9 13l-4 4-.8 3.8 3.8-.8 4-4M9 13l3 3M14 3.5v7m0 0l-3-3m3 3l3-3',
    home: 'M4 11l8-6.5 8 6.5M6 9.5V19.5h4.5v-5h3v5H18V9.5',
    unlock: 'M7 11V8a5 5 0 0 1 9.6-2M5.5 11h13v9h-13zM12 14.5v2',
    zero: 'M12 3v4M12 17v4M3 12h4M17 12h4M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
    power: 'M12 3.5v8M7.2 6.3a7.5 7.5 0 1 0 9.6 0',
    search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.3 15.3L20 20',
    swap: 'M4 8.5h14m0 0l-3.5-3.5M18 8.5L14.5 12M20 15.5H6m0 0l3.5-3.5M6 15.5L9.5 19',
    rotate: 'M19.5 12A7.5 7.5 0 1 1 17 6.4M19.5 4v4.5H15',
    undo: 'M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11', redo: 'M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
    close: 'M6 6l12 12M18 6L6 18', check: 'M5 12.5l4.5 4.5L19 7.5', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
    menu: 'M4 7h16M4 12h16M4 17h16',
    grid: 'M4 4h16v16H4zM4 9.3h16M4 14.6h16M9.3 4v16M14.6 4v16',
    lines: 'M4 4.5h16v15H4zM4 9.5h16M4 14.5h16M8 4.5v15',
    blank: 'M5 4h14v16H5z',
    sigma: 'M17.5 6V4.5h-11l6 7.5-6 7.5h11V18',
    image: 'M4 5h16v14H4zM4 16l4.5-4.5 3.5 3.5 3-3L20 17M15.5 9.5h.01',
    table: 'M4 5h16v14H4zM4 10h16M4 14.5h16M11 5v14',
    hr: 'M4 12h16',
    pagebreak: 'M4 9V4h16v5M4 15v5h16v-5M3 12h3M9 12h2M14 12h2M19 12h2',
    quote: 'M9.5 7.5c-3 .5-4.5 2.5-4.5 5.5v3.5h4v-4H6.5M18.5 7.5c-3 .5-4.5 2.5-4.5 5.5v3.5h4v-4h-2.5',
    list: 'M9 7h11M9 12h11M9 17h11M4.5 7h.01M4.5 12h.01M4.5 17h.01',
    olist: 'M10 7h10M10 12h10M10 17h10M4 5.5L5.5 5v4M4.2 13.5c.4-.6 1.8-.8 1.8.3 0 .9-1.8 1.4-1.8 2.2h2',
    print: 'M7 9V4h10v5M7 17H5a1.5 1.5 0 0 1-1.5-1.5v-5A1.5 1.5 0 0 1 5 9h14a1.5 1.5 0 0 1 1.5 1.5v5A1.5 1.5 0 0 1 19 17h-2M7 14h10v6H7z',
    shuffle: 'M4 7h3.5c4.5 0 4.5 10 9 10H20m0 0l-2.5-2.5M20 17l-2.5 2.5M4 17h3.5c1.4 0 2.3-.9 3-2.2M13.5 9.2C14.2 7.9 15.1 7 16.5 7H20m0 0l-2.5-2.5M20 7l-2.5 2.5',
    ruler: 'M3.5 16.5l13-13 4 4-13 13zM7.5 12.5l2 2M10.5 9.5l2 2M13.5 6.5l2 2',
    hand: 'M3 16.5c2.5-1 3.5-6 5.5-6s.5 6.5 2.5 6.5 3-6.5 5-6.5 1 5 2.5 5 2-1.5 2.5-2.5M3 20h18',
    move: 'M12 3v18M3 12h18M12 3L9.5 5.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5',
    eraser: 'M8.5 19.5h11M4.8 14.8l9.4-9.4a2 2 0 0 1 2.8 0l2.6 2.6a2 2 0 0 1 0 2.8l-7.9 7.9a3 3 0 0 1-4.2 0l-2.7-2.7a.8.8 0 0 1 0-1.2zM9 10.5l5.5 5.5',
    line: 'M5 19L19 5', arrow: 'M5 19L19 5m0 0h-7m7 0v7',
    rect: 'M4 6h16v12H4z', ellipse: 'M12 18.5c4.4 0 8-2.9 8-6.5s-3.6-6.5-8-6.5-8 2.9-8 6.5 3.6 6.5 8 6.5z',
    poly: 'M4 18l4-10 6 5 6-8', axes: 'M5 3.5v15.5h15.5M5 3.5L3 6M5 3.5L7 6M20.5 19l-2.5-2M20.5 19L18 21',
    text: 'M5 6.5V5h14v1.5M12 5v14M9.5 19h5', gear: 'M18.3 13.8L20.9 13.3L20.9 10.7L18.3 10.2A6.6 6.6 0 0 1 17.8 8.8L19.2 6.6L17.4 4.8L15.2 6.2A6.6 6.6 0 0 1 13.8 5.7L13.3 3.1L10.7 3.1L10.2 5.7A6.6 6.6 0 0 1 8.8 6.2L6.6 4.8L4.8 6.6L6.2 8.8A6.6 6.6 0 0 1 5.7 10.2L3.1 10.7L3.1 13.3L5.7 13.8A6.6 6.6 0 0 1 6.2 15.2L4.8 17.4L6.6 19.2L8.8 17.8A6.6 6.6 0 0 1 10.2 18.3L10.7 20.9L13.3 20.9L13.8 18.3A6.6 6.6 0 0 1 15.2 17.8L17.4 19.2L19.2 17.4L17.8 15.2A6.6 6.6 0 0 1 18.3 13.8zM9.4 12a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0 -5.2 0z',
    send: 'M4.5 12h13m0 0l-5-5m5 5l-5 5', back: 'M19.5 12h-13m0 0l5-5m-5 5l5 5', heightdown: 'M12 4v14m0 0l-4-4m4 4l4-4M5 20.5h14', heightup: 'M12 20V6m0 0l-4 4m4-4l4 4M5 3.5h14',
    bold: 'M7 4.5h6a3.5 3.5 0 0 1 0 7H7zM7 11.5h7a4 4 0 0 1 0 8H7z', underline: 'M7 4v7a5 5 0 0 0 10 0V4M5 20h14', strike: 'M4 12h16M16.5 7.5c-.6-1.8-2.4-3-4.5-3-2.5 0-4.5 1.3-4.5 3.4 0 4.6 9.5 2.7 9.5 7.6 0 2.1-2 3.5-5 3.5-2.4 0-4.2-1.2-4.8-3',
    box: 'M4 6.5h16v11H4zM8 12h8', sup: 'M4 19l6-8M4 11l6 8M15 6.5c.4-.8 1.2-1.2 2-1.2 1.1 0 1.9.7 1.9 1.6 0 1.6-3.9 2.6-3.9 4.1h4', sub: 'M4 15l6-8M4 7l6 8M15 15.5c.4-.8 1.2-1.2 2-1.2 1.1 0 1.9.7 1.9 1.6 0 1.6-3.9 2.6-3.9 4.1h4',
    sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4', moon: 'M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z',
    file: 'M6.5 3.5h7.5l4 4v13h-11.5zM14 3.5V7.5h4', camera: 'M4 8h3l1.8-2.5h6.4L17 8h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
    warn: 'M12 4l9 16H3zM12 10v4.5M12 17.5h.01', info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.5M12 7.8h.01',
    coin: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM14.8 8.8c-.5-.9-1.6-1.4-2.8-1.4-1.6 0-2.8.8-2.8 2.1 0 3 5.8 1.6 5.8 4.6 0 1.3-1.3 2.2-3 2.2-1.3 0-2.4-.5-3-1.5M12 5.8v1.6M12 16.4v1.8',

    ladder: 'M5 20V9M9 20V7M13 20V5M17 20V3.5M3.5 20h17', wave: 'M3 12c2-4 4-4 6 0s4 4 6 0 4-4 6 0',
    trash: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13', layers: 'M12 4l8.5 4.5L12 13 3.5 8.5zM3.5 12.5L12 17l8.5-4.5M3.5 16.5L12 21l8.5-4.5',
  };
  let css = `[data-i]::before{content:"";flex:none;width:16px;height:16px;background:currentColor;-webkit-mask:var(--ic) center/contain no-repeat;mask:var(--ic) center/contain no-repeat}
button.sm[data-i]::before{width:14px;height:14px}
[data-i].ionly::before,[data-i]:empty::before{margin:0}
`;
  for (const [k, d] of Object.entries(I)) {
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'><path d='${d}'/></svg>`;
    css += `[data-i="${k}"]{--ic:url("data:image/svg+xml,${encodeURIComponent(svg)}")}\n`;
  }
  if (typeof document !== 'undefined') { const st = document.createElement('style'); st.id = 'icons'; st.textContent = css; document.head.appendChild(st); }
  GP.icons = I;
  /** an inline SVG for canvases / innerHTML where a pseudo-element can't be used */
  GP.iconSVG = (k, size = 16) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${I[k] || ''}"/></svg>`;
})();
