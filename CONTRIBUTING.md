# Contributing

Corrections from people who do this work are the most useful contribution. You don't need to write code: [open an issue](https://github.com/jdc724/public-health-diagram-studio/issues/new/choose) and describe the change.

Never include client information, staff names or anything confidential.

## Edit a template

All templates are in [`assets/js/data.js`](assets/js/data.js). A flowchart box looks like this:

```js
// id, kind, words, optional details, then where it goes
['unit', 'ask', 'Is the unit back in range?', { who: 'Nurse', note: 'Same day' }, 'Yes > log', 'No > move'],
```

Kinds are `start`, `step`, `ask`, `doc`, `sub` and `end`. A decision writes each answer as `'Answer > id'`. Put the usual answer first, because it is drawn straight on.

A position looks like this:

```js
// id, title, id of the manager, optional details: name, note, color, vacant, staff, dot
['phn', 'Public Health Nurse', 'don', { note: '2.0 FTE', color: 'green', vacant: true }],
```

- `staff: true` places an adviser beside the line. `dot` is the id of a second manager.
- Put anything a department must decide in [square brackets].
- Give a source for every fact, such as an observation period. Prefer public agencies.
- Keep the `slug` the same. Links depend on it.

`npm run validate` runs the app's own checks on every template.

## Build and test

You need [Node.js](https://nodejs.org/) 20 or later.

```sh
npm install
npx playwright install chromium   # once, for the browser tests
npm run build                     # refresh generated pages
npm run validate
npm test
npm start                         # http://127.0.0.1:8080/
```

Don't edit files in `templates/` or `guide/`, `sitemap.xml`, `404.html`, or the marked blocks in `index.html`. The build overwrites them. Update the date in `site.json` when content changes.

## Accessibility

Changes must meet WCAG 2.1 AA, and PDFs must meet PDF/UA. The tests save sample files in `test-output/`. If you change `assets/js/pdf.js`, open a few in [PAC](https://pac.pdf-accessibility.org/) on Windows. Please also try interface changes with only a keyboard, at 200% zoom, and with a screen reader if you can.

## Licensing

By contributing, you agree that code is shared under the [MIT License](LICENSE) and templates under [CC BY 4.0](LICENSE-CONTENT).
