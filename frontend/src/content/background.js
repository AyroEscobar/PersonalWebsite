import { item, ui } from './item.js'
import { AGE } from './constants.js'

/*
  One short line of background, from facts.json: the two internships (RBC first, January to April
  2026; JPMorgan Chase, June to August 2026, in CIB), then his age and his school. Nothing about the
  year after this one.
*/

export const BACKGROUND = {
  label: ui('bg-label', 'Background'),
  title: item('bg-title', 'Software engineering internships at JPMorgan\u00a0Chase and RBC\u00a0Capital\u00a0Markets.', ['exp-jpm-2026', 'exp-rbc']),
  line: item(
    'bg-line',
    `Six trading-floor desks in four months at RBC, then a summer in CIB at JPMorgan\u00a0Chase. I’m ${AGE} and I study computer science at UT\u00a0Dallas.`,
    ['exp-rbc', 'exp-jpm-2026', 'identity-age', 'identity-student'],
  ),
}
