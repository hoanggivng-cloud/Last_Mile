# RQ3 matrix schema

`rq3-reconstruction.csv` contains exactly:

`scenario,fact,source,method,output,reconstructable,limitation`

The saved experiment is unchanged: 8 scenarios x 19 per-order facts + 1 global
fee-withdrawal fact = 153 data rows. This schema conversion does not rerun the
experiment or collect new chain data. The original detailed fact matrix and
reconstruction remain in `rq3-reconstruction.json`.

- `source`: one or more categories separated by `/`: event, receipt, state, block.
  Transaction calldata/sender obtained via RPC accompanies the receipt category;
  sender is not itself a transaction-receipt field. `method` explains the query.
- `method`: reconstruction procedure and the event/getter involved.
- `output`: JSON-encoded saved or explicitly derived result, with orderId,
  originalAssessment, deterministic flag, and sourcePointer into the saved JSON.
  Amounts are wei; timestamps are Unix seconds. Principal credits are not ETH
  transfers and exclude the separately reported dispute bond.
- `reconstructable`: `yes` only for the original full YES assessment. `no` means
  the complete fact is not reconstructable in general or is inapplicable here.
  Never interpret all `no` rows as failed reconstructions.
- `limitation`: retains the original limitations and distinguishes PARTIAL and
  N/A from general non-reconstructability.

Binary counts: **113 yes, 40 no**. The 40 no comprise **31 N/A, 8 PARTIAL, and
1 NO-in-general/PARTIAL-in-controlled-run**. The original categories are retained
inside `output.originalAssessment`. A withdrawal's occurrence/amount may be
available conditionally for the local run, but pooled account withdrawals are
not uniquely attributable to individual orders. The global fee withdrawal has
the same attribution limitation.

Regenerate the CSV offline from the saved JSON, from the project root:

```sh
node scripts/rq3-csv.js results/rq3-v1.1/rq3-reconstruction.json
```

New runs of `scripts/rq3-reconstruct.js` use the same serializer. Its normal
experiment-execution behavior is unchanged; it is not needed for this conversion.

## The 19 per-order fields

1. orderId
2. Buyer
3. Seller
4. Shipper
5. order creation
6. lifecycle/state sequence
7. state-transition timestamps
8. delivery marker/reference (proofHash value)
9. confirmation (buyer-confirmed vs timeout vs admin-resolved)
10. timeout execution
11. dispute initiation
12. evidence references/digests
13. Admin/Owner resolution
14. settlement outcome
15. Buyer credit/refund
16. Shipper payout
17. platform fee
18. dispute bond handling
19. withdrawal (occurrence + amount)

The extra global fact is `platform fee withdrawal (which withdraw() call swept
accumulated fees, and how much)`; it is not a twentieth per-order field.

Fact 19 is PARTIAL for all eight scenarios: account-level withdrawal discovery
does not establish per-order payout attribution or a general per-transaction
amount without the historical-state/single-transaction-block assumptions. The
extra global fact is NO in general, PARTIAL in the controlled run. An N/A fact
(for example evidence in a scenario with no dispute) is not a reconstruction
failure. Evidence content/authenticity, physical delivery, participant intent,
and adjudicator reasoning are not established by this on-chain matrix.
