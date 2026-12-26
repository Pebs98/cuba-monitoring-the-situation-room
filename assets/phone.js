// True on phones, held either way up, and on small touch tablets. The same condition opens the phone
// section at the end of site.css, so change both together. It is kept out of util.js because the
// collector imports that file outside a browser.
export const PHONE = matchMedia('(max-width: 760px), (max-width: 1000px) and (pointer: coarse)');
