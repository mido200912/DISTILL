export const Platform = {
  OS: 'android' as 'android' | 'ios' | 'web',
  select: <T>(spec: { android?: T; ios?: T; web?: T; default?: T }): T | undefined =>
    spec.android ?? spec.default,
};

export const I18nManager = {
  isRTL: false,
  allowRTL: (_allow: boolean) => {},
  forceRTL: (_force: boolean) => {},
};
