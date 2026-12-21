export interface IosInstallEnv {
  isIos: boolean;
  isIpad: boolean;
  isIphone: boolean;
  isInAppOrNonSafari: boolean;
  device: 'ipad' | 'iphone' | 'other';
}

const IN_APP_OR_NON_SAFARI_RE =
  /FBAN|FBAV|Instagram|Line\/|WhatsApp|Telegram|GSA\/|CriOS|FxiOS/i;

export function detectIosInstallEnvironment(
  userAgent: string,
  maxTouchPoints = 0
): IosInstallEnv {
  const isIpad = /iPad/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1);
  const isIphone = !isIpad && /iPhone|iPod/i.test(userAgent);
  const isIos = isIpad || isIphone;
  const isInAppOrNonSafari = isIos && IN_APP_OR_NON_SAFARI_RE.test(userAgent);
  const device = isIpad ? 'ipad' : isIphone ? 'iphone' : 'other';

  return {
    isIos,
    isIpad,
    isIphone,
    isInAppOrNonSafari,
    device,
  };
}
