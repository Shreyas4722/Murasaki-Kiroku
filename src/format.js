export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const fmt = (d, o) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', ...o });
export const clock = ms => new Date(ms).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
export const TONE = { Pending: 'default', 'On it': 'pink', Delayed: 'pink', Completed: 'purple', Finished: 'purple', Missed: 'default', Planned: 'default' };
