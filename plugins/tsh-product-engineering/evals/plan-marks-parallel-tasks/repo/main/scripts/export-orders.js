#!/usr/bin/env node
// Usage: node scripts/export-orders.js <orders.json>
import { readFileSync } from "node:fs";

const [file] = process.argv.slice(2);
const orders = JSON.parse(readFileSync(file, "utf8"));
console.log("id,status,placedAt");
for (const order of orders) console.log([order.id, order.status, order.placedAt].join(","));
