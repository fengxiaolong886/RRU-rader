const paths = {
  radar:'<circle cx="12" cy="12" r="9"/><path d="M12 12l6-6M8 16a5.65 5.65 0 0 1 0-8m8 8a5.65 5.65 0 0 1-8 0"/><circle cx="12" cy="12" r="1"/>',
  building:'<path d="M3 21h18M6 21V7l6-4 6 4v14M10 21v-5h4v5M9 10h1m4 0h1M9 13h1m4 0h1"/>',
  box:'<path d="m12 3 8.5 4.8v8.5L12 21l-8.5-4.7V7.8L12 3Zm0 9 8.5-4.2M12 12 3.5 7.8M12 12v9m-4-15.8 8.2 4.6"/>',
  compare:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16M6 9h3m6 0h3M6 13h3m6 0h3"/>',
  trend:'<path d="M3 4v16h17M7 15l4-5 4 3 5-6m0 0h-4m4 0v4"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  bookmark:'<path d="M6 4h12v16l-6-4-6 4V4Z"/>',
  search:'<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4.8 4.8"/>',
  chevron:'<path d="m8 10 4 4 4-4"/>',
  tower:'<path d="m6 21 6-13 6 13M9 15h6m-8 3h10M5 13a7 7 0 0 1 0-9m14 9a7 7 0 0 0 0-9M8 11a4 4 0 0 1 0-5m8 5a4 4 0 0 0 0-5"/><circle cx="12" cy="8" r="1"/>',
  file:'<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>',
  activity:'<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  shield:'<path d="M12 22c5-3 8-6 8-13V5l-8-3-8 3v4c0 7 3 10 8 13Zm-3-10 2 2 4-5"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  external:'<path d="M14 5h5v5m0-5-8 8m7 1v5H5V6h5"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  calendar:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4m8-4v4M4 10h16"/>',
  download:'<path d="M12 4v11m-4-4 4 4 4-4m-11 5v4h14v-4"/>',
  link:'<path d="m10 13 4-4m-6 7-1 1a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m2 8a3.5 3.5 0 0 0 5 0l4-4a3.5 3.5 0 0 0-5-5l-1 1"/>',
};

export function icon(name, extra = '') {
  return `<svg class="icon ${extra}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${paths[name] ?? ''}</svg>`;
}
