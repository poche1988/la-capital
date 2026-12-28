/** Phones and tablets get on-screen controls. `?touch=1` forces them on a desktop for testing. */
export const isTouchDevice: boolean =
  typeof window !== 'undefined' &&
  (new URLSearchParams(window.location.search).get('touch') === '1' || window.matchMedia?.('(pointer: coarse)').matches === true)
