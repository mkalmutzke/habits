import { defaultChannels } from '../notifications/reminderTime.js'

// What a new habit reminder starts with: the default time from Settings and
// the channels that are on (v4.2: shared by the add and edit windows).
export function reminderDefaults(settings, pushOnThisDevice) {
  return {
    defaultTime: settings?.default_remind_time ?? '09:00',
    defaultChannels: defaultChannels(settings ?? { inapp_on: true }, pushOnThisDevice),
    pushOnThisDevice,
  }
}
