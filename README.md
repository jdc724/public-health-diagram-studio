# Public Health Diagram Studio

[![Checks](https://github.com/jdc724/public-health-diagram-studio/actions/workflows/checks.yml/badge.svg)](https://github.com/jdc724/public-health-diagram-studio/actions/workflows/checks.yml)
[![Code: MIT](https://img.shields.io/badge/code-MIT-0b5c4e)](LICENSE)
[![Templates: CC BY 4.0](https://img.shields.io/badge/templates-CC%20BY%204.0-0b5c4e)](LICENSE-CONTENT)

Create flowcharts and organizational diagrams, with templates for local health departments.

**[Open Diagram Studio](https://jdc724.github.io/public-health-diagram-studio/)** · [Browse templates](https://jdc724.github.io/public-health-diagram-studio/templates/) · [Guide](https://jdc724.github.io/public-health-diagram-studio/guide/)

![The editor. A referral flowchart in three lanes, for the client, the health department and a partner agency, with one decision open for editing beside it.](assets/img/screenshot-flowchart.png)

## What it does

- **Lays itself out.** Write what goes in each box. Boxes and lines arrange themselves, and lines stay out of the boxes.
- **Handles real processes.** Decisions, loops back, steps at the same time, and a lane for each person or team.
- **Handles real departments.** Vacancies, advisers beside the line, staff with two managers, and a color key.
- **Starts from what you have.** Paste a list of steps, an indented outline or a staff spreadsheet.
- **Exports accessible files.** Download a picture or a tagged PDF, or copy the diagram in words.
- **Keeps your work private.** There are no accounts or analytics, and diagrams stay in the browser.

| An organizational chart | Checks and downloads |
| --- | --- |
| ![A health department chart with color for each division and a vacant position shown with a dashed outline](assets/img/screenshot-org-chart.png) | ![The download panel with picture and PDF buttons and a description to copy](assets/img/screenshot-download.png) |

## Templates

| Flowcharts | Organizational charts |
| --- | --- |
| [Reportable disease report](https://jdc724.github.io/public-health-diagram-studio/templates/reportable-disease-report.html) | [Small health department](https://jdc724.github.io/public-health-diagram-studio/templates/small-health-department.html) |
| [Outbreak investigation](https://jdc724.github.io/public-health-diagram-studio/templates/outbreak-investigation.html) | [Large health department](https://jdc724.github.io/public-health-diagram-studio/templates/large-health-department.html) |
| [Closed-loop referral](https://jdc724.github.io/public-health-diagram-studio/templates/closed-loop-referral.html) | [Incident command structure](https://jdc724.github.io/public-health-diagram-studio/templates/incident-command.html) |
| [Vaccine temperature excursion](https://jdc724.github.io/public-health-diagram-studio/templates/vaccine-temperature-excursion.html) | [Community coalition](https://jdc724.github.io/public-health-diagram-studio/templates/community-coalition.html) |
| [Animal bite report](https://jdc724.github.io/public-health-diagram-studio/templates/animal-bite-report.html) | [Grant program team](https://jdc724.github.io/public-health-diagram-studio/templates/grant-program-team.html) |
| [Food permit and plan review](https://jdc724.github.io/public-health-diagram-studio/templates/food-permit-plan-review.html) |  |
| [Public message approval](https://jdc724.github.io/public-health-diagram-studio/templates/public-message-approval.html) |  |
| [Quality improvement cycle](https://jdc724.github.io/public-health-diagram-studio/templates/quality-improvement-cycle.html) |  |
| [Community health assessment and improvement](https://jdc724.github.io/public-health-diagram-studio/templates/community-health-improvement.html) |  |

Text in [square brackets] is for your department to fill in. The templates are a starting point, not legal or medical advice. Have program leads check each one against your state's laws and local protocols.

## Use it in your health department

**As it is:** share the [live site](https://jdc724.github.io/public-health-diagram-studio/). There is nothing to install.

**With your own content:** fork this repository, then

1. edit the templates in [`assets/js/data.js`](assets/js/data.js);
2. put your site address in [`site.json`](site.json), and replace or remove the `connect` message there;
3. run `npm install` and `npm run build`, then commit;
4. turn on GitHub Pages for the `main` branch, or copy the files to any web server.

## Development

The site is plain HTML, CSS and JavaScript with no framework. A small Node script generates the template and guide pages.

```sh
npm install
npm start          # http://127.0.0.1:8080/
npm run build      # refresh generated pages after editing content
npm run validate   # templates, layout, pasted lists and internal links
npm test           # features, downloads and accessibility, in a real browser
npm run links      # reference links
```

```text
index.html             The app
assets/js/diagram.js   Layout, drawing, text versions, checks and list reading
assets/js/data.js      Templates
assets/js/app.js       Pages and editing
assets/js/pdf.js       PDF export
assets/js/metrics.js   Letter widths, so layout is the same everywhere
scripts/guide.mjs      Guide
templates/, guide/     Generated pages
scripts/               Build, checks and tests
site.json              Site address and last-updated date
```

`npm run validate` lays out every template in six styles and 800 made-up diagrams. It fails if a box covers another box or a line runs through one. Boxes that someone moves by hand are not checked.

## Accessibility

The target is WCAG 2.1 AA. Everything that can be done by dragging can also be done with buttons and a keyboard. Every change is tested with [axe-core](https://github.com/dequelabs/axe-core) at desktop and phone widths, in light and dark themes. Automated tests can't find every barrier, so please [report any you meet](https://github.com/jdc724/public-health-diagram-studio/issues/new/choose).

PDFs are tagged to PDF/UA-1. The drawing is a figure with a description, and the same content follows as headings and lists. Every template, and stress tests with long and accented text, is checked with [veraPDF](https://verapdf.org/) on every change. PAC runs only on Windows, so it isn't part of the automated tests. If you change the PDF code, check the files in `test-output/` with [PAC](https://pac.pdf-accessibility.org/) too, because it finds problems that veraPDF misses. The PDF font covers Latin letters. If a diagram uses other characters, the app says which ones and suggests a picture instead.

Use the PDF button rather than the browser's "Save as PDF", which doesn't produce a PDF/UA file.

## Privacy

Diagrams are saved in the browser's local storage. They aren't sent anywhere, don't follow you to another device, and are lost if browser data is cleared, so download a backup. Fonts and code load from the same site. Leave client information out of a diagram.

## Contributing

Corrections and suggestions are welcome, especially from people who do this work. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License and credits

Code is under the [MIT License](LICENSE). Template and guide content, meaning `assets/js/data.js`, `scripts/guide.mjs` and the pages generated from them, is under [CC BY 4.0](LICENSE-CONTENT). To credit it: "Public Health Diagram Studio by jdc724, CC BY 4.0", with a link to this repository.

PDFs are made with [PDFKit](https://pdfkit.org/) (MIT). The typeface is [Public Sans](https://public-sans.digital.gov/) (SIL Open Font License). The photo of John Corbin isn't covered by either license. This is an independent project, not affiliated with or endorsed by the agencies it links to.
