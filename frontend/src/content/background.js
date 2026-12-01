import { item, ui } from './item.js'
import { AGE } from './constants.js'

/*
  Background, dense after the spacious sections: the two internships as a list on hairlines (company,
  role, dates), newest first, from facts.json (exp-jpm-2026, exp-rbc), then his age and his school.
  Nothing about the year after this one.
*/

export const BACKGROUND = {
  label: ui('bg-label', 'Background'),
  roles: [
    { id: 'bg-jpm', org: 'JPMorgan\u00a0Chase', role: 'Software Engineer Intern, CIB', dates: 'June to August 2026', facts: ['exp-jpm-2026'] },
    { id: 'bg-rbc', org: 'RBC Capital\u00a0Markets', role: 'Software Engineer Intern, six trading-floor desks in four months', dates: 'January to April 2026', facts: ['exp-rbc'] },
  ],
  note: item('bg-note', `I’m ${AGE} and I study computer science at UT\u00a0Dallas.`, ['identity-age', 'identity-student']),
}
