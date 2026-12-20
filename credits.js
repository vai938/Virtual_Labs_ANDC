let container = document.getElementById("container");

// Create the table element
let table = document.createElement("table");
const jsonData = [
  {
    "S.no.": 1,
    Department: "a",
    "Name of Experiment": "e1",
    "HTML page": "p1",
    Animation: "p2",
    Simulator: "p2",
  },
  {
    "S.no.": 2,
    Department: "b",
    "Name of Experiment": "e2",
    "HTML page": "p2",
    Animation: "p4",
    Simulator: "p1",
  },
  {
    "S.no.": 3,
    Department: "c",
    "Name of Experiment": "e3",
    "HTML page": "p3",
    Animation: "p3",
    Simulator: "p1",
  },
  {
    "S.no.": 4,
    Department: "d",
    "Name of Experiment": "e4",
    "HTML page": "p4",
    Animation: "p3",
    Simulator: "p1",
  },
];
// Build an accessible table from the rows above.
let cols = Object.keys(jsonData[0]);

table.className = "data-table";

let caption = document.createElement("caption");
caption.textContent = "Students' contribution to virtual lab development";
table.appendChild(caption);

let thead = document.createElement("thead");
let headRow = document.createElement("tr");
cols.forEach((item) => {
  let th = document.createElement("th");
  th.scope = "col";
  th.textContent = item;
  headRow.appendChild(th);
});
thead.appendChild(headRow);
table.appendChild(thead);

let tbody = document.createElement("tbody");
jsonData.forEach((item) => {
  let tr = document.createElement("tr");
  Object.values(item).forEach((elem) => {
    let td = document.createElement("td");
    td.textContent = elem;
    tr.appendChild(td);
  });
  tbody.appendChild(tr);
});
table.appendChild(tbody);

container.appendChild(table);
