"""Figure 3 - interaction sequence (PlantUML, one diagram).

Lifelines: Buyer, Seller, Shipper, Owner/Admin, DeliveryContract. State changes
are self-messages on DeliveryContract. PlantUML draws dashed lifelines straight
through message and guard labels; after rendering, every lifeline is
interrupted where it passes behind a label (a standard typographic knockout),
computed from the text boxes in the SVG - no hand-placed coordinates.
"""
from __future__ import annotations

import re

import figlib as F

FIG = "fig3_sequence"


def build_puml() -> tuple[str, list[dict]]:
    k = F.contract_constants()
    H = F.fmt_duration
    acc, dlv = H(k["ACCEPT_TIMEOUT"]), H(k["DELIVERY_TIMEOUT"])
    conf, disp, evw = H(k["CONFIRMATION_TIMEOUT"]), H(k["DISPUTE_TIMEOUT"]), H(k["EVIDENCE_WINDOW"])
    min_wei = F.fmt_int(k["MIN_ORDER_AMOUNT"])
    bond = k["DISPUTE_BOND_BPS"] / 10_000
    # code evidence for the callers / guards / actions drawn here (same checks as Figure 1)
    F.require_in("createOrder", r"msg\.value >= MIN_ORDER_AMOUNT", r"amount: msg\.value - fee")
    F.require_in("assignShipper", r"onlySeller", r"assignedAt = uint64\(block\.timestamp\)")
    F.require_in("acceptAssignment", r"onlyShipper", r"pickupTime = block\.timestamp")
    F.require_in("markDelivered", r"onlyShipper", r"confirmationDeadline = ts \+ CONFIRMATION_TIMEOUT")
    F.require_in("confirmDelivery", r"onlyBuyer", r"block\.timestamp <= orders\[orderId\]\.confirmationDeadline")
    F.require_in("claimTimeout", r"block\.timestamp > orders\[orderId\]\.confirmationDeadline")
    F.require_in("raiseDispute", r"msg\.sender == o\.buyer \|\| msg\.sender == o\.shipper", r"msg\.value == requiredBond",
                 r"disputeDeadline = ts \+ DISPUTE_TIMEOUT")
    F.require_in("submitEvidence", r"msg\.sender == o\.buyer \|\| msg\.sender == o\.shipper",
                 r"block\.timestamp <= o\.disputeDeadline")
    F.require_in("cancelOrder", r"msg\.sender == o\.buyer \|\| msg\.sender == o\.seller",
                 r"o\.assignedAt \+ ACCEPT_TIMEOUT", r"o\.pickupTime \+ DELIVERY_TIMEOUT",
                 r"pendingWithdrawals\[o\.buyer\] \+= o\.amount")
    F.require_in("resolveDispute", r"onlyOwner", r"deadline - DISPUTE_TIMEOUT \+ EVIDENCE_WINDOW",
                 r"block\.timestamp <= deadline")
    F.require_in("claimDisputeTimeout", r"block\.timestamp > orders\[orderId\]\.disputeDeadline",
                 r"pendingWithdrawals\[o\.disputeInitiator\] \+= o\.disputeBond")
    F.require_in("withdraw", r"pendingWithdrawals\[msg\.sender\] = 0", r"call\{value: amount\}")
    font = F.FONT
    puml = f"""@startuml
skinparam monochrome true
skinparam shadowing false
skinparam roundCorner 0
skinparam backgroundColor white
skinparam defaultFontName "{font}"
skinparam defaultFontSize 11
skinparam participantBackgroundColor white
skinparam participantBorderColor black
skinparam legendBackgroundColor white
skinparam legendBorderColor black
skinparam legendFontSize 11
skinparam legendFontName "{font}"
skinparam sequenceGroupBackgroundColor white
skinparam sequenceGroupHeaderFontSize 11
skinparam sequenceGroupFontSize 11
skinparam sequenceLifeLineBorderColor black
skinparam responseMessageBelowArrow false
skinparam ArrowThickness 0.8
hide footbox
' teoz: each state-change self-message ("& C -> C") is drawn in the same row as the call causing it
!pragma teoz true

participant Buyer
participant Seller
participant Shipper
participant "Owner/Admin" as Owner
participant DeliveryContract as C

Buyer -> C : createOrder() [value ≥ {min_wei} wei]
& C -> C : CREATED; A = value − fee
break CREATED
  Buyer -> C : cancelOrder() [Buyer or Seller]
  & C -> C : CANCELLED; credit A to Buyer
end
Seller -> C : assignShipper(shipper)
& C -> C : ASSIGNED; assignedAt = t
break ASSIGNED, t > assignedAt + {acc}
  Buyer -> C : cancelOrder() [any account]
  & C -> C : CANCELLED; credit A to Buyer
end
Shipper -> C : acceptAssignment()
& C -> C : IN_TRANSIT; pickupTime = t
break IN_TRANSIT, t > pickupTime + {dlv}
  Buyer -> C : cancelOrder() [any account]
  & C -> C : CANCELLED; credit A to Buyer
end
Shipper -> C : markDelivered(proofHash)
& C -> C : DELIVERED; c = t + {conf}
alt t ≤ c
  Buyer -> C : confirmDelivery()
  & C -> C : COMPLETED; credit A to Shipper
else t > c
  Shipper -> C : claimTimeout() [any account]
  & C -> C : COMPLETED; credit A to Shipper
else t ≤ c : dispute by Buyer or Shipper
  Buyer -> C : raiseDispute() [value = D]
  & C -> C : DISPUTED; t_d = t; d = t_d + {disp}
  Buyer -> C : submitEvidence(hash) [t ≤ d]
  Shipper -> C : submitEvidence(hash) [t ≤ d]
  alt t_d + {evw} ≤ t ≤ d
    Owner -> C : resolveDispute(favorBuyer)
    & C -> C : COMPLETED or CANCELLED;\\ncredit A + D to winner
  else t > d : any account
    Shipper -> C : claimDisputeTimeout()
    & C -> C : SPLIT; split A; D to initiator
  end
end
Shipper -> C : withdraw() [beneficiary; pull payment]

legend left
t = block.timestamp; c = confirmationDeadline; d = disputeDeadline; t_d = time of raiseDispute()
A = Order.amount = value − fee; D = dispute bond = floor({bond:.2f} × A)
endlegend
@enduml
"""
    prov = [
        {"label": "24 h / 48 h / 72 h / 7 d, 10,000 wei, D = floor(0.10 x A)",
         "source": "contracts/DeliveryContract.sol", "field": "constants (same as Figure 1)"},
        {"label": "callers, guards and state changes of each message", "source": "contracts/DeliveryContract.sol",
         "field": "modifiers / require(...) / assignments per function (asserted by fig3_sequence.py)"},
    ]
    return puml, prov


def knock_out_lifelines(svg_path, pad=1.5):
    """Interrupt dashed vertical lifelines wherever they pass behind a text label."""
    s = svg_path.read_text(encoding="utf-8")
    boxes = []
    for m in re.finditer(r"<text\b([^>]*)>", s):
        a = m.group(1)
        g = lambda n: re.search(rf'\b{n}="([-\d.]+)"', a)
        x, y, fs, tl = g("x"), g("y"), g("font-size"), g("textLength")
        if not (x and y and fs and tl):
            continue
        x, y, fs, tl = float(x.group(1)), float(y.group(1)), float(fs.group(1)), float(tl.group(1))
        boxes.append((x - pad, y - 0.9 * fs - pad, x + tl + pad, y + 0.3 * fs + pad))

    def split(m):
        tag = m.group(0)
        if "stroke-dasharray" not in tag:
            return tag
        v = {n: float(re.search(rf'\b{n}="([-\d.]+)"', tag).group(1)) for n in ("x1", "y1", "x2", "y2")}
        if abs(v["x1"] - v["x2"]) > 0.01:
            return tag
        x, y0, y1 = v["x1"], min(v["y1"], v["y2"]), max(v["y1"], v["y2"])
        cuts = sorted((t, b) for (l, t, r, b) in boxes if l <= x <= r and b > y0 and t < y1)
        if not cuts:
            return tag
        segs, cur = [], y0
        for t, b in cuts:
            if t > cur:
                segs.append((cur, t))
            cur = max(cur, b)
        if cur < y1:
            segs.append((cur, y1))
        out = []
        for a, b in segs:
            t2 = re.sub(r'\by1="[-\d.]+"', f'y1="{a:.3f}"', tag)
            t2 = re.sub(r'\by2="[-\d.]+"', f'y2="{b:.3f}"', t2)
            out.append(t2)
        return "".join(out)

    s = re.sub(r"<line\b[^>]*/>", split, s)
    # strict monochrome: PlantUML's near-black #181818 strokes/fills -> black
    s = re.sub(r"#181818\b", "#000000", s, flags=re.I)
    svg_path.write_text(s, encoding="utf-8")


def main():
    F.OUT_DIR.mkdir(parents=True, exist_ok=True)
    puml, prov = build_puml()
    src = F.OUT_DIR / f"{FIG}.puml"
    src.write_text(puml, encoding="utf-8")
    F.run([F.java_exe(), "-Djava.awt.headless=true", "-jar", F.plantuml_jar(), "-tsvg", "-charset", "UTF-8",
           "-o", str(F.OUT_DIR), str(src)])
    svg = F.OUT_DIR / f"{FIG}.svg"
    knock_out_lifelines(svg)
    size = F.normalize_svg_size(svg)
    F.export(svg)
    F.write_provenance(FIG, prov)
    print(FIG, {k: round(v, 2) for k, v in size.items()})


if __name__ == "__main__":
    main()
