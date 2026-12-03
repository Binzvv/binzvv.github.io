const two = (n) => String(n).padStart(2, '0');

export const date = (t) => {
  const d = new Date(t);
  return `${two(d.getDate())}.${two(d.getMonth() + 1)}.${d.getFullYear()}`;
};

export const time = (t) => {
  const d = new Date(t);
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
};

export const count = (n) => String(n).padStart(3, '0');
