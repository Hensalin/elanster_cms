const fs = require("fs");
const V = {
  a: ["One workspace for tasks, timelines and team workload.", "Tasks, plans and workload live together.", "Everything the team is doing, in one place."],
  b: ["Per user per month on the Team plan.", "$12 per user, billed monthly.", "Team plan pricing, per person."],
  c: ["Keep the work in one list.", "Every task and subtask together.", "One list the whole team can read."],
  d: ["See each piece of work against the calendar.", "Plan tasks on a timeline.", "Spot slips on the calendar early."],
  e: ["See who has too much and who has space.", "Check each person's week at a glance.", "Move work before someone is overloaded."],
  f: ["Read what was finished and what is late.", "Reports show progress without a meeting.", "See which projects are on track."],
  g: ["FlowDesk brings tasks, timelines and team workload into one workspace, so a team can see what is planned, who is doing it and what is late.", "Task lists, the timeline, the workload view and reports all use the same tasks, so they always agree.", "One workspace shows what is planned, who owns it and what is late."],
  h: ["How much is the Team plan?", "What does the Team plan cost?", "Is the Team plan billed monthly?"],
  i: ["Is FlowDesk a time-tracking tool?", "Does FlowDesk track hours?", "Can FlowDesk send invoices?"],
  j: ["How long does it take to start?", "Do we need a setup call?", "How quickly can a team begin?"],
  k: ["Ready to see FlowDesk with your own work?", "Book a demo with your own tasks.", "Start on the free plan today."],
  l: ["A team can start in an afternoon, with no setup call. Free for up to 5 people.", "No setup call. Free for up to 5 people.", "Start in an afternoon. Cancel any time."],
  m: ["Tasks, timelines and team workload in one workspace for small teams.", "Project management for small teams.", "Plan work, see workload, report progress."],
};
const order = ["a","b","c","d","e","f","g","h","i","j","k","l","m"];
const pages = [["a","b","c","d","e","f","g","h","i","j","k","l","m"]];
// page sequences from the request
const seq = [
  "a","b","c","d","e","f","g","h","i","j","k","l","m",
  "a","g","h","i","j","k","l","m",
  "k","l","m",
];
const out = {}; let id = 1;
for (const g of seq) for (let i = 0; i < 3; i++) out[String(id++)] = V[g][i];
fs.writeFileSync(__dirname + "/batch6.json", JSON.stringify(out, null, 1));
console.log(id - 1);
