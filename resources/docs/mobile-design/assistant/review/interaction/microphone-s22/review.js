"use strict";
const get = (id) => document.getElementById(id);
const select = get("journey");
const base = "../../../../../validation/voice-microphone/";
const groups = new Map();
for (const [i, row] of pairs.entries()) {
  if (!groups.has(row.group)) {
    const group = document.createElement("optgroup");
    group.label = row.group;
    select.append(group);
    groups.set(row.group, group);
  }
  groups.get(row.group).append(new Option(row.label, String(i)));
}
function figure(name, screen, title) {
  const fig = document.createElement("figure");
  const caption = document.createElement("figcaption");
  const size = document.createElement("span");
  size.textContent = screen.size;
  caption.append(name, size);
  const full = document.createElement("a");
  const img = new Image();
  full.href = base + screen.dir + "/" + screen.frame + ".png";
  img.src = full.href;
  img.alt = name + " · " + title + ". " + screen.caption;
  full.append(img);
  const desc = document.createElement("p");
  desc.className = "caption";
  desc.textContent = screen.caption;
  const log = document.createElement("a");
  log.href = base + screen.dir + "/run.json";
  log.className = "record";
  log.textContent = name + " receipt";
  fig.append(caption, full, desc, log);
  return fig;
}
function show(index) {
  const i = (index + pairs.length) % pairs.length;
  select.value = String(i);
  const row = pairs[i];
  get("count").textContent = i + 1 + " of " + pairs.length;
  get("title").textContent = row.title;
  get("note").textContent = row.note;
  get("kind").textContent = row.group;
  get("source").textContent = row.source;
  get("board").replaceChildren(
    figure(row.left.name, row.left, row.title),
    figure(row.right.name, row.right, row.title),
  );
  history.replaceState(null, "", "#" + row.key);
}
get("previous").onclick = () => show(Number(select.value) - 1);
get("next").onclick = () => show(Number(select.value) + 1);
select.onchange = () => show(Number(select.value));
function fromLink() {
  show(
    Math.max(
      0,
      pairs.findIndex((r) => r.key === location.hash.slice(1)),
    ),
  );
}
window.addEventListener("hashchange", fromLink);
fromLink();
