export const generateTempPassword = () =>
  Math.random().toString(36).slice(-8);
