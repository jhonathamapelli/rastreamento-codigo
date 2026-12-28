const texts = {
  pt: {
    morning: 'Bom dia!',
    afternoon: 'Boa tarde!',
    evening: 'Boa noite!',
    subtitle: 'Entre para acompanhar seus veículos.',
    failed: 'CPF ou senha incorretos. Confira os dados e tente de novo.',
  },
  en: {
    morning: 'Good morning!',
    afternoon: 'Good afternoon!',
    evening: 'Good evening!',
    subtitle: 'Log in to follow your vehicles.',
    failed: 'Incorrect CPF or password. Check your details and try again.',
  },
};

export const loginTexts = (language) => (language?.startsWith('pt') ? texts.pt : texts.en);

export const greeting = (text, hour = new Date().getHours()) => {
  if (hour >= 5 && hour < 12) {
    return text.morning;
  }
  return hour >= 12 && hour < 18 ? text.afternoon : text.evening;
};

// Pontuação no fim é mantida para não atrapalhar e-mails como 12.joao@exemplo.com.
const isCpfLike = (value) => /^([\d.-]*\d)?$/.test(value) && value.replace(/\D/g, '').length <= 11;

// O login guardado e enviado ao servidor continua só com números; a pontuação é apenas visual.
export const parseLogin = (value) => (isCpfLike(value) ? value.replace(/\D/g, '') : value);

export const formatLogin = (value) => {
  if (!/^\d{1,11}$/.test(value)) {
    return value;
  }
  const head = value
    .slice(0, 9)
    .match(/\d{1,3}/g)
    .join('.');
  return value.length > 9 ? `${head}-${value.slice(9)}` : head;
};
