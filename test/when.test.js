const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parse } = require('../src/core/when.js');

// Saturday 12 December 2026, 4:54 PM local time
const NOW = new Date(2026, 11, 12, 16, 54, 0);
const at = (h, m, dayOffset = 0) => Math.round((new Date(2026, 11, 12 + dayOffset, h, m, 0) - NOW) / 1000);

test('durations after "in"', () => {
  const cases = {
    'Remind me in 20 minutes to call Sam': 1200,
    'remind me in an hour and a half to eat': 5400,
    'in half an hour, stretch': 1800,
    'remind me in 1 hour 15 minutes to leave': 4500,
    'in two hours and 30 minutes check the oven': 9000,
    'in 90 seconds': 90,
    'remind me in a minute': 60,
    'in 3 days renew the domain': 3 * 86400,
    'in about 10 mins': 600,
    'in forty five minutes': 2700,
    'in 2.5 hours': 9000,
  };
  for (const [text, seconds] of Object.entries(cases)) assert.equal(parse(text, NOW), seconds, text);
});

test('clock times, today or the next time the clock shows them', () => {
  const cases = {
    'remind me at five pm to take the bins out': at(17, 0),
    'remind me at 5pm': at(17, 0),
    'at 5 p.m. call Sam': at(17, 0),
    'Remind me at 6:30 to call mum': at(18, 30), // no am/pm: 6:30 PM comes first
    'at 4:30 to water the plants': at(4, 30, 1), // 4:30 PM has passed; 4:30 AM tomorrow
    'remind me at 9am': at(9, 0, 1), // passed today: tomorrow
    'remind me tomorrow at 9am to send the invoice': at(9, 0, 1),
    'tomorrow at 9 send the invoice': at(9, 0, 1),
    'at noon tomorrow': at(12, 0, 1),
    'at midnight': at(0, 0, 1),
    'at 21:15 lock the door': at(21, 15),
    'at 8 tonight': at(20, 0),
    "at seven o'clock": at(19, 0),
  };
  for (const [text, seconds] of Object.entries(cases)) assert.equal(parse(text, NOW), seconds, text);
});

test('the first time named wins; nothing understood gives null', () => {
  assert.equal(parse('in 10 minutes remind me to look at 3 files', NOW), 600);
  assert.equal(parse('at 5pm, check in 2 tabs', NOW), at(17, 0));
  for (const text of ['remind me tomorrow to call Sam', 'remind me later', 'remind me to look at the oven', 'recuérdame en 20 minutos', '', 'at 25:00', 'at 13pm', 'in a while']) {
    assert.equal(parse(text, NOW), null, text);
  }
});
