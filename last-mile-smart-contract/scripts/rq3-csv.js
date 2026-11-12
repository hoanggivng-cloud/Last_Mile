// Paper-facing RQ3 CSV. Pure conversion of saved reconstruction; no RPC or transactions.
const fs = require("fs");
const path = require("path");

const COLUMNS = ["scenario", "fact", "source", "method", "output", "reconstructable", "limitation"];
const STATES = ["CREATED", "ASSIGNED", "IN_TRANSIT", "DELIVERED", "CONFIRMED", "COMPLETED", "DISPUTED", "CANCELLED", "SPLIT"];
const SOURCES = [
  "event/state", "event/state", "event/state", "event/state", "event/state/block",
  "event/state", "event/block", "event/state", "event", "event", "event/state",
  "event", "event/receipt", "event/state", "event/state", "event/state", "state",
  "event", "receipt/state/block",
];

function factValue(index, order, reconstruction) {
  const st = order.currentState;
  const ev = order.reconstructedFromEvents;
  const split = ev.disputeTimeoutSplit;
  const pathTaken = ev.settlementPath || "";
  const buyerPrincipal = split ? split.buyerShare
    : /buyer refunded/.test(pathTaken) ? st.amount : "0";
  const shipperPrincipal = split ? split.shipperShare
    : /shipper paid/.test(pathTaken) ? st.amount : "0";
  const status = { code: st.status, name: STATES[st.status] };
  const values = [
    order.orderId,
    ev.buyer,
    ev.seller,
    ev.shipper,
    { eventTimestamp: ev.creationTimestampFromEvent, blockTimestamp: ev.creationTimestampFromBlock, stateTimestamp: st.createdAt },
    { initialState: "CREATED", updates: ev.statusSequence.map(s => ({ ...s, state: STATES[s.status] })), finalState: status },
    ev.statusSequence.map(s => ({ timestamp: s.timestamp, blockNumber: s.blockNumber, state: STATES[s.status] })),
    { eventValue: ev.deliveryProofValueFromEvent, latestStateValue: st.proofHash },
    { settlementPath: ev.settlementPath, cancellationReason: ev.orderCancelledReason },
    { settlementPath: ev.settlementPath, events: order.rawEventLog.filter(e => ["TimeoutCompleted", "DisputeTimeoutSplit", "OrderCancelled"].includes(e.name)) },
    { reason: ev.disputeReasonFromEvent, initiator: st.disputeInitiator, bondWei: ev.disputeBondFromEvent, deadline: ev.disputeDeadlineFromEvent },
    ev.evidenceSubmissionHistory,
    ev.disputeResolution,
    { finalState: status, settlementPath: ev.settlementPath },
    { principalCreditWei: buyerPrincipal, bondAllocation: ev.disputeBondSettlement, basis: "Net principal derived from saved settlement path/amount or split; bond recorded separately, not an ETH receipt." },
    { principalCreditWei: shipperPrincipal, bondAllocation: ev.disputeBondSettlement, basis: "Net principal derived from saved settlement path/amount or split; bond recorded separately, not an ETH receipt." },
    { platformFeeWei: st.platformFee },
    ev.disputeBondSettlement,
    { accountWithdrawals: reconstruction.withdrawCalls.filter(w => [st.buyer, st.shipper].some(a => a.toLowerCase() === w.caller.toLowerCase())), perOrderAttribution: null, basis: "Account-level calls, possibly covering multiple orders; not allocated to this order." },
  ];
  if (!(index in values)) throw new Error(`Unknown per-order fact index ${index}`);
  return values[index];
}

function paperRows(document) {
  const reconstruction = document.reconstruction;
  const matrix = document.factMatrix;
  if (!reconstruction || !Array.isArray(matrix)) throw new Error("Expected reconstruction and factMatrix");
  const orders = new Map(reconstruction.orders.map((o, i) => [o.orderId, { order: o, index: i }]));
  const fields = [...new Set(matrix.filter(r => r.orderId !== null).map(r => r.field))];
  if (fields.length !== 19) throw new Error(`Expected 19 order fields, got ${fields.length}`);
  return matrix.map(row => {
    const assessment = row.reconstructable;
    let value, source, pointer, method = row.source;
    let limitation = row.limitation || "";
    if (row.orderId === null) {
      source = "receipt/state/block";
      value = { accountWithdrawals: reconstruction.withdrawCalls, perOrderFeeAttribution: null };
      pointer = "/reconstruction/withdrawCalls";
      method += "; saved calls are account-level; their per-order fee contribution is not encoded";
    } else {
      const item = orders.get(row.orderId);
      if (!item) throw new Error(`Missing order ${row.orderId}`);
      const index = fields.indexOf(row.field);
      source = SOURCES[index];
      pointer = `/reconstruction/orders/${item.index}`;
      value = factValue(index, item.order, reconstruction);
      if (index === 12) {
        method = "DisputeResolved event gives winner/decision. Caller requires transaction.from via RPC (not a receipt field), correlated with ownership history; saved output does not contain adjudicator reasoning.";
      }
      if (index === 14 || index === 15) method += "; principal shown is derived from saved path and amount/split; bond is a separate allocation";
      if (index === 18) limitation += " Saved withdrawal calls are pooled by account and cannot be attributed uniquely to an individual order.";
    }
    if (assessment.startsWith("N/A")) {
      limitation = `${assessment}. This fact did not occur in this scenario; no is not a reconstruction failure. ${limitation}`.trim();
      value = { applicability: "not applicable", reason: assessment };
    } else if (assessment !== "YES") {
      limitation = `${assessment}. Binary no means not fully reconstructable in general; conditional local output is retained. ${limitation}`.trim();
    }
    return {
      scenario: row.scenario,
      fact: row.field,
      source,
      method,
      output: JSON.stringify({ orderId: row.orderId, originalAssessment: assessment, deterministic: row.deterministic, sourcePointer: pointer, value }),
      reconstructable: assessment === "YES" ? "yes" : "no",
      limitation,
    };
  });
}

function toCsv(document) {
  const escape = value => `"${String(value ?? "").replace(/"/g, '""')}"`;
  return [COLUMNS.join(","), ...paperRows(document).map(row => COLUMNS.map(c => escape(row[c])).join(","))].join("\n") + "\n";
}

module.exports = { COLUMNS, paperRows, toCsv };
if (require.main === module) {
  const input = path.resolve(process.argv[2] || path.join(__dirname, "..", "results", "rq3-v1.1", "rq3-reconstruction.json"));
  const output = path.join(path.dirname(input), "rq3-reconstruction.csv");
  const document = JSON.parse(fs.readFileSync(input, "utf8"));
  fs.writeFileSync(output, toCsv(document));
  console.log(`Wrote ${paperRows(document).length} rows to ${output} (offline conversion).`);
}
