# Expiry Risk Agent

A working demo app for **Brightwater Medical**, a fictional surgical and wound-care maker-distributor with consigned stock at hospital sites. The agent finds lots that are about to expire on hospital shelves and recommends what to do with each one, so supply planners can cut expiry write-offs.

> All companies, sites, products, lots and numbers in this app are fictional and generated for demonstration.

## What it does

- **Expiry risk briefing.** A Claude-written morning briefing with a KPI strip (value at risk, value recoverable), an action table of at-risk lots, and a detail drawer that shows the math and the agent's reasoning for each recommendation (transfer, discount, return to partner, or write off). Planners approve actions in the app.
- **GS1 barcode scan.** Scan or type a GS1 barcode to read the GTIN, lot and expiry date, validate the check digit, and see the lot's risk at a site. Works with a keyboard-wedge scanner or a photo of a label.
- **Ask the agent.** Ask questions in plain English. The agent uses tools over the inventory data to answer and explain.
- **CFO dashboard.** Expiry exposure for the next 120 days by month, site and product, split into recovered, awaiting approval and unavoidable write-off. It updates live as the planner approves actions, and stands in for a NetSuite role dashboard in the software demo.
- **Operations log.** A running log of scans and approved actions, standing in for the ERP record (for example NetSuite inventory transfers).

## Files

| File | Purpose |
| --- | --- |
| `index.html` | The complete app as one page |
| `head.html` | Page markup and styles |
| `data.js` | Synthetic data generator (sites, SKUs, lots) |
| `app.js` | Risk analysis, briefing, action table, detail drawer, ask-the-agent, CFO dashboard |
| `gs1.js` | GS1 barcode parsing and GTIN check-digit validation |
| `scan.js` | Barcode scan tab and operations log |

## How it was built

Built with [Claude](https://claude.ai) as an AI pair builder, and run as a Claude artifact that calls Claude live for the briefing and agent answers. Barcode rendering and decoding use bwip-js and ZXing.
