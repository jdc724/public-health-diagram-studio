// The guide. Each section is [id, heading, HTML].
import { Diagram } from './content.mjs';

const KINDS = {
  start: 'Where the process begins. Use one.',
  step: 'One action. Start with a verb.',
  ask: 'A question with two or more answers. Label every answer.',
  doc: 'Something that is written, sent or filed.',
  sub: 'A process with its own flowchart or procedure.',
  end: 'Where a path finishes. You can have more than one.',
};
const shape = (type) =>
  `<svg viewBox="0 0 92 46" aria-hidden="true">${Diagram.shapes(
    Diagram.scene(Diagram.normalize({ nodes: [{ id: 'a', type, text: '.' }] }), { heading: false })
      .nodes[0].art.filter((s) => s.d)
      .map((s) => ({ ...s, width: 4 })),
  )}</svg>`.replace(/<svg viewBox="[^"]*"/, () => {
    const n = Diagram.scene(Diagram.normalize({ nodes: [{ id: 'a', type, text: '.' }] }), { heading: false })
      .nodes[0];
    return `<svg viewBox="${n.x - 4} ${n.y - 4} ${n.w + 8} ${n.h + 8}"`;
  });

export const GUIDE = [
  [
    'choose',
    'Choose the right diagram',
    `<p>Use a flowchart when people need to know what happens next. Use an organizational chart when they need to know who reports to whom. If the steps never branch, a numbered list is easier to read than either.</p>`,
  ],
  [
    'shapes',
    'Know the flowchart shapes',
    `<table><caption class="vh">Flowchart shapes and what they mean</caption><thead><tr><th scope="col">Shape</th><th scope="col">Name</th><th scope="col">Use it for</th></tr></thead><tbody>
${Object.entries(KINDS)
  .map(([t, use]) => `<tr><td>${shape(t)}</td><th scope="row">${Diagram.TYPES[t]}</th><td>${use}</td></tr>`)
  .join('\n')}
</tbody></table>`,
  ],
  [
    'write',
    'Write few words in each box',
    `<p>Aim for eight words or fewer. Put time limits and exceptions in the note, and put instructions in a procedure. Name the job, not the person, so the chart still works after someone leaves.</p>`,
  ],
  [
    'decide',
    'Ask one question in each decision',
    `<p>Write a question that staff can answer with what they know at that moment. Give every answer a label and a next step, even when the next step is to stop. In Diagram Studio, the first answer carries straight on and the others step aside, so put the usual answer first.</p>`,
  ],
  [
    'lanes',
    'Use lanes when work changes hands',
    `<p>Fill in “Who does it” for each step, then turn on lanes under “Title and layout”. Every line that crosses a lane is a handoff. Handoffs are where work waits or gets lost, so check each one.</p>`,
  ],
  [
    'org',
    'Keep organizational charts honest',
    `<p>Show positions first and names second. Mark vacancies, because they explain workload. Use “Also reports to” for shared staff and “Place beside the line” for advisers and assistants.</p>
<p>Put the effective date under the title. Charts go out of date quickly, so name someone to update it. If you have a staff spreadsheet, <a href="../">paste it in</a> to redraw the chart from current data.</p>`,
  ],
  [
    'color',
    'Use color to group, not to tell',
    `<p>Some people cannot see color differences, and many copies are printed in black and white. Say the same thing in words, and fill in what each color means so that it appears in the key. Three or four colors are usually enough. The colors here have enough contrast with their text.</p>`,
  ],
  [
    'access',
    'Share the words along with the picture',
    `<p>Screen readers cannot read the boxes in an image. Each time you share a diagram:</p>
<ul class="ticks">
<li>Copy the description from the Download tab into the alt text box of your document, slide or web page.</li>
<li>Put the diagram in words near the picture, or link to it.</li>
<li>Use the accessible PDF when you need a file. It has the drawing and the same content as tagged text. Your browser’s “Save as PDF” does not do this.</li>
</ul>`,
  ],
  [
    'test',
    'Test it with someone who does the work',
    `<p>Ask a colleague to follow a real case through the chart with a finger while you watch and say nothing. Fix every place where they stop. Then ask what the chart leaves out.</p>`,
  ],
  [
    'more',
    'Learn more',
    `<ul class="ticks">
<li><a href="https://www.w3.org/WAI/tutorials/images/complex/">Complex images tutorial (W3C Web Accessibility Initiative)</a></li>
<li><a href="https://digital.gov/guides/plain-language">Plain language guide (Digital.gov)</a></li>
<li><a href="https://www.ihi.org/library/model-for-improvement">Model for Improvement (Institute for Healthcare Improvement)</a></li>
</ul>`,
  ],
];
