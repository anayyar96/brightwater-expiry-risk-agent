# Halverson Supply Tracker

A working demo app for **Halverson General Hospital**, a fictional hospital that loses supplies to expiry because deliveries go straight onto department shelves without anyone recording what arrived, which lot it is, or when it expires. The demo covers two departments: the **Emergency Department (ED)** and **Interventional Radiology (IR)**.

> All hospitals, vendors, products, lots and numbers in this app are fictional and generated for demonstration.

## The workflow

- **Receive to shelf.** Shows today's gap (receipt confirmed, on-hand never updated, no lot or expiry captured), then the fix: scan the GS1 barcode at put-away to record GTIN, lot, expiry and quantity in the right department. Flags short-dated deliveries.
- **On hand.** Live on-hand by department, product and lot, with days to expiry.
- **Nurse scan-out.** Nurses scan items as they take them. On-hand drops for that lot, and the nurse is warned if the item is close to expiry, expired (blocked, with a one-tap pull), or if an older lot of the same item is on the shelf. No patient information is recorded.
- **Expiry agent.** A Claude-written briefing and a ranked list of lots that will expire before they're used, with the math and a recommendation for each: move to the other department, return to the vendor, flag for use-first, or pull now. A person approves every action.
- **Ask the agent.** Plain-English questions answered by Claude using tools over live on-hand data.
- **Finance view.** Supplies projected to expire on the shelf in the next 120 days, by month, department and product. Falls live as items are used and actions approved.
- **Activity log.** Every receipt, scan-out, pull and approved action, plus lot trace.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | The complete app as one page (built from the files below) |
| `head.html` | Page markup and styles |
| `gs1.js` | GS1 barcode parsing and GTIN check-digit validation |
| `data.js` | Departments, products, starting shelf lots, today's delivery, and the expiry risk analysis |
| `app.js` | Receiving, on-hand, scan-out, agent, finance view, activity log |

## How it was built

Built with [Claude](https://claude.ai) as an AI pair builder, and run as a Claude artifact that calls Claude live for the briefing, lot reasoning and agent answers. Barcode rendering and decoding use bwip-js and ZXing.
