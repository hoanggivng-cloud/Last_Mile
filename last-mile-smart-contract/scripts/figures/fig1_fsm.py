"""Figure 1 - order-lifecycle finite-state machine, landscape, orthogonal edges.

Hand-placed SVG (svgkit): rectangular states, right-angle transitions, labels
in the form "function() [guard] / action". Durations, the minimum order value
and the bond rate come from the contract constants, and every guard/action
drawn here is asserted against the function body, so the script fails if the
code changes. CONFIRMED (enum slot 4) is never assigned and is not drawn.
"""
from __future__ import annotations

import figlib as F
import svgkit as K

FIG = "fig1_fsm"
FONT_SIZE_PT = 11.0
PRINT_WIDTH_CM = F.PRINT_WIDTH_CM * FONT_SIZE_PT / K.FS


def assert_code():
    F.require_in("createOrder", r"msg\.value >= MIN_ORDER_AMOUNT", r"amount: msg\.value - fee",
                 r"status: OrderStatus\.CREATED", r"pendingWithdrawals\[owner\(\)\] \+= fee")
    F.require_in("assignShipper", r"onlySeller", r"inStatus\(orderId, OrderStatus\.CREATED\)",
                 r"status = OrderStatus\.ASSIGNED", r"assignedAt = uint64\(block\.timestamp\)")
    F.require_in("acceptAssignment", r"onlyShipper", r"inStatus\(orderId, OrderStatus\.ASSIGNED\)",
                 r"status = OrderStatus\.IN_TRANSIT", r"pickupTime = block\.timestamp")
    F.require_in("markDelivered", r"onlyShipper", r"inStatus\(orderId, OrderStatus\.IN_TRANSIT\)",
                 r"status = OrderStatus\.DELIVERED", r"confirmationDeadline = ts \+ CONFIRMATION_TIMEOUT")
    F.require_in("confirmDelivery", r"onlyBuyer", r"block\.timestamp <= orders\[orderId\]\.confirmationDeadline",
                 r"status = OrderStatus\.COMPLETED", r"pendingWithdrawals\[o\.shipper\] \+= o\.amount")
    F.require_in("claimTimeout", r"block\.timestamp > orders\[orderId\]\.confirmationDeadline",
                 r"status = OrderStatus\.COMPLETED", r"pendingWithdrawals\[o\.shipper\] \+= o\.amount")
    F.require_in("raiseDispute", r"msg\.sender == o\.buyer \|\| msg\.sender == o\.shipper",
                 r"block\.timestamp <= o\.confirmationDeadline", r"msg\.value == requiredBond",
                 r"status = OrderStatus\.DISPUTED", r"disputeDeadline = ts \+ DISPUTE_TIMEOUT")
    F.require_in("disputeBond", r"amount \* DISPUTE_BOND_BPS\) / 10_000")
    F.require_in("submitEvidence", r"inStatus\(orderId, OrderStatus\.DISPUTED\)",
                 r"msg\.sender == o\.buyer \|\| msg\.sender == o\.shipper", r"block\.timestamp <= o\.disputeDeadline")
    F.require_in("resolveDispute", r"onlyOwner", r"block\.timestamp >= deadline - DISPUTE_TIMEOUT \+ EVIDENCE_WINDOW",
                 r"block\.timestamp <= deadline", r"favorBuyer\) \{ o\.status = OrderStatus\.CANCELLED",
                 r"else \{ o\.status = OrderStatus\.COMPLETED",
                 # bond goes to the initiator if they won, else to the winner -> always to the winner
                 r"bondRecipient = initiatorWon \? o\.disputeInitiator : winner",
                 r"pendingWithdrawals\[bondRecipient\] \+= o\.disputeBond")
    F.require_in("claimDisputeTimeout", r"block\.timestamp > orders\[orderId\]\.disputeDeadline",
                 r"status = OrderStatus\.SPLIT", r"shipperShare = o\.amount / 2",
                 r"buyerShare = o\.amount - shipperShare",
                 r"pendingWithdrawals\[o\.disputeInitiator\] \+= o\.disputeBond")
    F.require_in("cancelOrder", r"s == OrderStatus\.CREATED\) \{ require\(msg\.sender == o\.buyer \|\| msg\.sender == o\.seller",
                 r"s == OrderStatus\.ASSIGNED\) \{ require\(block\.timestamp > o\.assignedAt \+ ACCEPT_TIMEOUT",
                 r"s == OrderStatus\.IN_TRANSIT\) \{ require\(block\.timestamp > o\.pickupTime \+ DELIVERY_TIMEOUT",
                 r"status = OrderStatus\.CANCELLED", r"pendingWithdrawals\[o\.buyer\] \+= o\.amount")


class Labels:
    """Draw text blocks and remember their boxes so the script can refuse overlaps."""

    def __init__(self, c: K.Canvas):
        self.c, self.boxes = c, []

    def put(self, rows, x, top, anchor="start", name=""):
        w, h = K.Canvas.block_size(rows)
        x0 = {"start": x, "middle": x - w / 2, "end": x - w}[anchor]
        for i, r in enumerate(rows):
            s, b = (r, False) if isinstance(r, str) else r
            if anchor == "middle":
                self.c.text(x, top + K.FS * 0.8 + i * K.LH, s, bold=b, anchor="middle")
            else:
                self.c.text(x0 if anchor == "start" else x, top + K.FS * 0.8 + i * K.LH, s, bold=b, anchor=anchor)
        box = (x0, top, x0 + w, top + h, name)
        self.boxes.append(box)
        return box

    def check(self, W, H):
        for i, a in enumerate(self.boxes):
            assert a[0] >= 0 and a[2] <= W and a[1] >= 0 and a[3] <= H, f"label outside page: {a}"
            for b in self.boxes[i + 1:]:
                if a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]:
                    raise SystemExit(f"label overlap: {a[4]} / {b[4]}")


def build():
    assert_code()
    k = F.contract_constants()
    H = F.fmt_duration
    acc, dlv = H(k["ACCEPT_TIMEOUT"]), H(k["DELIVERY_TIMEOUT"])
    conf, disp, evw = H(k["CONFIRMATION_TIMEOUT"]), H(k["DISPUTE_TIMEOUT"]), H(k["EVIDENCE_WINDOW"])
    min_wei = F.fmt_int(k["MIN_ORDER_AMOUNT"])
    bond = f"{k['DISPUTE_BOND_BPS'] / 10_000:.2f}"
    dag = lambda fn: "†" if F.is_pausable(fn) else ""
    states = [s for s in F.order_states() if s not in F.unreachable_states()]
    assert set(states) == {"CREATED", "ASSIGNED", "IN_TRANSIT", "DELIVERED", "COMPLETED",
                           "DISPUTED", "CANCELLED", "SPLIT"}, states
    assert F.unreachable_states() == ["CONFIRMED"]
    terminal = {"COMPLETED", "CANCELLED", "SPLIT"}

    W = F.PRINT_WIDTH_CM * F.PT_PER_CM
    M, BH, PAD, GAP = 4.0, 18.0, 6.0, 26.0
    lh = K.LH
    bw = {s: K.width(s, bold=True) + 2 * PAD + (4 if s in terminal else 0) for s in states}

    # ---------------------------------------------------------------- x grid
    x = {}
    x["CREATED"] = M + 26
    x["ASSIGNED"] = x["CREATED"] + bw["CREATED"] + GAP
    x["IN_TRANSIT"] = x["ASSIGNED"] + bw["ASSIGNED"] + GAP
    x["DELIVERED"] = x["IN_TRANSIT"] + bw["IN_TRANSIT"] + GAP
    x["COMPLETED"] = W - M - bw["COMPLETED"]
    cx = lambda s: x[s] + bw[s] / 2
    right = lambda s: x[s] + bw[s]
    x["DISPUTED"] = cx("DELIVERED") - bw["DISPUTED"] / 2
    split_entry = cx("COMPLETED") - 14             # DISPUTED -> SPLIT turns down here
    done_entry = right("COMPLETED") - 10           # DISPUTED -> COMPLETED turns up here
    x["SPLIT"] = split_entry - bw["SPLIT"] / 2
    cancel_drop = cx("ASSIGNED")                   # common cancelOrder() line drops here
    x["CANCELLED"] = cancel_drop - bw["CANCELLED"] / 2

    # ---------------------------------------------------------------- labels
    L_create = [f"createOrder(){dag('createOrder')}", "[Buyer; value", f"≥ {min_wei} wei]", "/ A = value − fee"]
    L_assign = [f"assignShipper(){dag('assignShipper')}", "[Seller]", "/ assignedAt = t"]
    L_accept = ["acceptAssignment()", "[assigned Shipper]", "/ pickupTime = t"]
    L_mark = ["markDelivered(proofHash)", "[assigned Shipper]", f"/ c = t + {conf}"]
    L_confirm = ["confirmDelivery()", "[Buyer; t ≤ c]", "/ credit A to Shipper"]
    L_claim = ["claimTimeout()", "[any account; t > c]", "/ credit A to Shipper"]
    L_raise = ["raiseDispute(reason)", "[Buyer or Shipper;", "t ≤ c; value = D]", "/ lock D; t_d = t;",
               f"d = t_d + {disp}"]
    L_evid = ["submitEvidence(hash)", "[Buyer or Shipper; t ≤ d]", "/ store hash, state unchanged"]
    L_res_s = ["resolveDispute(favorBuyer = false)", f"[Owner; t_d + {evw} ≤ t ≤ d]",
               "/ credit A + D to Shipper"]
    L_res_b = ["resolveDispute(", "favorBuyer = true)", f"[Owner; t_d + {evw} ≤ t ≤ d]",
               "/ credit A + D to Buyer"]
    L_split = ["claimDisputeTimeout()", "[any account; t > d]", "/ credit floor(A/2) to Shipper,", "rest to Buyer; D to initiator"]
    L_cancel = ["cancelOrder()", "[from CREATED: Buyer or Seller;", "from ASSIGNED: any account,",
                f"t > assignedAt + {acc};", "from IN_TRANSIT: any account,", f"t > pickupTime + {dlv}]",
                "/ credit A to Buyer"]
    hgt = lambda rows: len(rows) * lh

    # ---------------------------------------------------------------- y grid
    top_ct = M                                     # claimTimeout label
    y_ct = top_ct + hgt(L_claim) + 3               # claimTimeout horizontal
    Y1 = y_ct + 4 + max(map(hgt, (L_assign, L_accept, L_mark, L_confirm))) + 3 + BH / 2
    yb = Y1 + BH / 2 + 12                          # cancel bus
    raise_top = Y1 + BH / 2 + 4
    evid_top = raise_top + hgt(L_raise) + 4
    Y2 = evid_top + hgt(L_evid) / 2
    resb_top = evid_top + hgt(L_evid) + 4
    Y3 = resb_top + hgt(L_res_b) + 4 + BH / 2
    leg_top = Y3 + BH / 2 + 10
    legend = [
        [("Notation", True), "t = block.timestamp", "c = confirmationDeadline", "d = disputeDeadline"],
        ["", "t_d = time of raiseDispute()", "A = Order.amount = value − fee",
         f"D = dispute bond = floor({bond} × A)"],
        ["", "fee: platform fee, credited to owner, never refunded", "† rejected while paused",
         "double border: terminal state"],
    ]
    Hh = leg_top + 4 + hgt(legend[0]) + M
    y = {"CREATED": Y1, "ASSIGNED": Y1, "IN_TRANSIT": Y1, "DELIVERED": Y1, "COMPLETED": Y1,
         "DISPUTED": Y2, "CANCELLED": Y3, "SPLIT": Y3}

    c = K.Canvas(W, Hh, F.FONT)
    lab = Labels(c)

    # states
    for s in states:
        c.rect(x[s], y[s] - BH / 2, bw[s], BH, double=s in terminal)
        c.text(cx(s), y[s] + K.FS * 0.35, s, bold=True, anchor="middle")

    # main row
    c.dot(M + 3, Y1)
    c.poly([(M + 3, Y1), (x["CREATED"], Y1)])
    lab.put(L_create, M, Y1 + BH / 2 + 3, name="create")
    for a, b, rows in (("CREATED", "ASSIGNED", L_assign), ("ASSIGNED", "IN_TRANSIT", L_accept),
                       ("IN_TRANSIT", "DELIVERED", L_mark), ("DELIVERED", "COMPLETED", L_confirm)):
        c.poly([(right(a), Y1), (x[b], Y1)])
        mid = (right(a) + x[b]) / 2
        lab.put(rows, mid, Y1 - BH / 2 - 3 - hgt(rows), "middle", name=rows[0])

    # claimTimeout over the top: DELIVERED -> COMPLETED
    ct_out = right("DELIVERED") - 12
    c.poly([(ct_out, Y1 - BH / 2), (ct_out, y_ct), (cx("COMPLETED"), y_ct), (cx("COMPLETED"), Y1 - BH / 2)])
    lab.put(L_claim, (ct_out + cx("COMPLETED")) / 2, top_ct, "middle", name="claim")

    # cancelOrder(): CREATED / ASSIGNED / IN_TRANSIT -> bus -> CANCELLED
    exits = [right("CREATED") - 8, cx("ASSIGNED"), cx("IN_TRANSIT")]
    for ex in exits:
        c.line(ex, Y1 + BH / 2, ex, yb)
    c.line(exits[0], yb, exits[-1], yb)
    c.poly([(cancel_drop, yb), (cancel_drop, Y3 - BH / 2)])
    c.dot(cancel_drop, yb, 1.4)
    cancel_top = max(lab.boxes[0][3] + 4, yb + 4)
    lab.put(L_cancel, cancel_drop - 4, cancel_top, "end", name="cancel")

    # raiseDispute: DELIVERED -> DISPUTED (label left of the vertical)
    c.poly([(cx("DELIVERED"), Y1 + BH / 2), (cx("DELIVERED"), Y2 - BH / 2)])
    lab.put(L_raise, cx("DELIVERED") - 4, raise_top, "end", name="raise")

    # submitEvidence: self-loop on the left side of DISPUTED
    lx = x["DISPUTED"] - 12
    c.poly([(x["DISPUTED"], Y2 - 4), (lx, Y2 - 4), (lx, Y2 + 4), (x["DISPUTED"], Y2 + 4)])
    lab.put(L_evid, lx - 4, evid_top, "end", name="evid")

    # resolveDispute(false): DISPUTED -> COMPLETED (up on the right)
    c.poly([(right("DISPUTED"), Y2 - 4), (done_entry, Y2 - 4), (done_entry, Y1 + BH / 2)])
    lab.put(L_res_s, done_entry - 4, Y2 - 4 - 3 - hgt(L_res_s), "end", name="res_s")

    # claimDisputeTimeout: DISPUTED -> SPLIT
    c.poly([(right("DISPUTED"), Y2 + 4), (split_entry, Y2 + 4), (split_entry, Y3 - BH / 2)])
    lab.put(L_split, split_entry - 4, Y2 + 4 + 6, "end", name="split")

    # resolveDispute(true): DISPUTED -> CANCELLED (down, then left)
    rb_out = x["DISPUTED"] + 8
    c.poly([(rb_out, Y2 + BH / 2), (rb_out, Y3), (right("CANCELLED"), Y3)])
    lab.put(L_res_b, rb_out - 4, Y3 - 3 - hgt(L_res_b), "end", name="res_b")

    # legend (bottom band)
    c.line(M, leg_top, W - M, leg_top, sw=0.4)
    lx0 = M
    for col in legend:
        b = lab.put(col, lx0, leg_top + 4, name="legend")
        lx0 = b[2] + 18

    lab.check(W, Hh)
    # Preserve the existing layout and clearances while increasing print type.
    # Do not normalize back to 16 cm: that would reduce the type to 8 pt again.
    scale = FONT_SIZE_PT / K.FS
    c.items = [f'<g transform="scale({scale})">', *c.items, '</g>']
    c.w *= scale
    c.h *= scale
    prov = [
        {"label": f"{acc} / {conf} / {disp} / {dlv}, evidence window {evw}, {min_wei} wei, D = {bond} x A",
         "source": "contracts/DeliveryContract.sol",
         "field": "ACCEPT_TIMEOUT, CONFIRMATION_TIMEOUT, DISPUTE_TIMEOUT, DELIVERY_TIMEOUT, EVIDENCE_WINDOW, "
                  "MIN_ORDER_AMOUNT, DISPUTE_BOND_BPS"},
        {"label": "states (CONFIRMED omitted: never assigned)", "source": "contracts/DeliveryContract.sol",
         "field": "enum OrderStatus"},
        {"label": "guards / actions on every edge", "source": "contracts/DeliveryContract.sol",
         "field": "require(...) and assignments in each function body (asserted by fig1_fsm.py)"},
        {"label": "dagger (paused)", "source": "contracts/DeliveryContract.sol", "field": "whenNotPaused modifier"},
    ]
    return c, prov


def main():
    F.OUT_DIR.mkdir(parents=True, exist_ok=True)
    c, prov = build()
    svg = F.OUT_DIR / f"{FIG}.svg"
    c.save(svg)
    size = F.normalize_svg_size(svg, max_width_cm=PRINT_WIDTH_CM)
    F.export(svg, print_width_cm=PRINT_WIDTH_CM)
    F.write_provenance(FIG, prov)
    print(FIG, {k: round(v, 2) for k, v in size.items()})


if __name__ == "__main__":
    main()
