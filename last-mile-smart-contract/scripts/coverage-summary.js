const fs = require("fs");
const libCoverage = require("istanbul-lib-coverage");

const coverage = JSON.parse(
  fs.readFileSync("coverage.json", "utf8")
);

for (const [file, data] of Object.entries(coverage)) {
  if (!file.endsWith("DeliveryContract.sol")) continue;

  const fc = libCoverage.createFileCoverage(data);
  const summary = fc.toSummary();

  console.log("\nDeliveryContract.sol");

  console.log(
    "Statements:",
    `${summary.statements.covered}/${summary.statements.total}`,
    `(${summary.statements.pct}%)`
  );

  console.log(
    "Branches:",
    `${summary.branches.covered}/${summary.branches.total}`,
    `(${summary.branches.pct}%)`
  );

  console.log(
    "Functions:",
    `${summary.functions.covered}/${summary.functions.total}`,
    `(${summary.functions.pct}%)`
  );

  console.log(
    "Lines:",
    `${summary.lines.covered}/${summary.lines.total}`,
    `(${summary.lines.pct}%)`
  );

  console.log("\nUncovered functions:");

  for (const [id, count] of Object.entries(data.f)) {
    if (count === 0) {
      const fn = data.fnMap[id];
      console.log(
        `- ${fn.name} (line ${fn.loc.start.line})`
      );
    }
  }

  console.log(
    "\nUncovered executable lines:",
    fc.getUncoveredLines().join(", ")
  );
}