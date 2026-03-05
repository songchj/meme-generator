import { init } from '@instantdb/react';

const DEFAULT_APP_ID = '587dd76e-f1d3-4ea9-863d-d52029591d3f';

const appId = import.meta.env.VITE_INSTANT_APP_ID ?? DEFAULT_APP_ID;

export const db = init({ appId });
