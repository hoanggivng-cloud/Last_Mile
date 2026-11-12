// Transfer ownership of the deployed DeliveryContract away from a compromised key.
//
// Single-step OpenZeppelin Ownable.transferOwnership(newOwner), sent once by the current owner.
// Keys come only from .env (never written anywhere else):
//   SEPOLIA_PRIVATE_KEY   current (compromised) owner key, used for this one transaction
//   SEPOLIA_OWNER_ADDRESS new owner address (its key stays in .env as SEPOLIA_OWNER_PRIVATE_KEY)
// Run:  CONTRACT_ADDRESS=0x... node scripts/transfer-ownership.js
// Output: results/sepolia-v1.1/ownership-transfer.json (tx hash, block, old/new owner, before/after reads).
require("dotenv").config({ quiet: true });
const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");

async function main() {
  const address = process.env.CONTRACT_ADDRESS;
  const newOwner = process.env.SEPOLIA_OWNER_ADDRESS;
  if (!ethers.isAddress(address) || !ethers.isAddress(newOwner)) throw new Error("CONTRACT_ADDRESS / SEPOLIA_OWNER_ADDRESS missing");
  const provider = new ethers.JsonRpcProvider(process.env.SEPOLIA_RPC_URL);
  const net = await provider.getNetwork();
  if (net.chainId !== 11155111n) throw new Error(`not Sepolia: chainId ${net.chainId}`);
  const signer = new ethers.Wallet(process.env.SEPOLIA_PRIVATE_KEY, provider);
  const abi = ["function owner() view returns (address)", "function transferOwnership(address newOwner)",
               "event OwnershipTransferred(address indexed previousOwner, address indexed newOwner)"];
  const c = new ethers.Contract(address, abi, signer);

  const before = await c.owner();
  if (before.toLowerCase() !== signer.address.toLowerCase()) throw new Error(`signer ${signer.address} is not owner (${before})`);
  if (before.toLowerCase() === newOwner.toLowerCase()) throw new Error("new owner equals current owner");

  const tx = await c.transferOwnership(newOwner);
  console.log("sent", tx.hash);
  const rc = await tx.wait(1);
  if (rc.status !== 1) throw new Error(`tx reverted: ${tx.hash}`);
  const ev = rc.logs.map((l) => { try { return c.interface.parseLog(l); } catch { return null; } })
    .find((e) => e && e.name === "OwnershipTransferred");
  const after = await c.owner();
  if (after.toLowerCase() !== newOwner.toLowerCase()) throw new Error(`owner() after = ${after}`);

  const block = await provider.getBlock(rc.blockNumber);
  const out = {
    purpose: "Move contract ownership off a private key that had been committed to git history (compromised).",
    network: "sepolia", chainId: Number(net.chainId), contractAddress: address,
    method: "Ownable.transferOwnership(address) (single-step, OpenZeppelin 5)",
    txHash: tx.hash, blockNumber: rc.blockNumber, blockTimestampIso: new Date(block.timestamp * 1000).toISOString(),
    from: signer.address, previousOwner: before, newOwner, ownerAfter: after,
    event: ev ? { previousOwner: ev.args.previousOwner, newOwner: ev.args.newOwner } : null,
    gasUsed: rc.gasUsed.toString(), effectiveGasPriceWei: (rc.gasPrice ?? 0n).toString(),
    explorerUrl: `https://sepolia.etherscan.io/tx/${tx.hash}`,
  };
  const outPath = path.join(__dirname, "..", "results", "sepolia-v1.1", "ownership-transfer.json");
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2) + "\n");
  console.log(JSON.stringify(out, null, 2));
}

main().catch((e) => { console.error(e.shortMessage || e.message); process.exit(1); });
