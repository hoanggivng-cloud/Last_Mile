// Retire the compromised wallet: sweep its remaining Sepolia ETH to the current contract owner.
// One plain ETH transfer, nothing else. Keys come only from .env (SEPOLIA_PRIVATE_KEY = retired key,
// SEPOLIA_OWNER_ADDRESS = destination). Output: results/sepolia-v1.1/retired-wallet-sweep.json
require("dotenv").config({ quiet: true });
const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");

async function main() {
  const provider = new ethers.JsonRpcProvider(process.env.SEPOLIA_RPC_URL);
  if ((await provider.getNetwork()).chainId !== 11155111n) throw new Error("not Sepolia");
  const retired = new ethers.Wallet(process.env.SEPOLIA_PRIVATE_KEY, provider);
  const to = process.env.SEPOLIA_OWNER_ADDRESS;
  if (!ethers.isAddress(to) || to.toLowerCase() === retired.address.toLowerCase()) throw new Error("bad destination");

  const fee = await provider.getFeeData();
  // A plain transfer is 21,000 gas, but the RPC estimates ~207k for this destination (a 21,000-gas attempt ran out of
  // gas, status 0, tx 0xf9ef9dce...e66). Use the estimate plus headroom; unused gas is refunded.
  const gasLimit = ((await provider.estimateGas({ from: retired.address, to, value: 1n })) * 12n) / 10n;
  const maxFeePerGas = fee.maxFeePerGas * 2n;                       // headroom; unused part is refunded
  const maxPriorityFeePerGas = fee.maxPriorityFeePerGas < maxFeePerGas ? fee.maxPriorityFeePerGas : maxFeePerGas;
  const balance = await provider.getBalance(retired.address);
  const value = balance - gasLimit * maxFeePerGas;
  if (value <= 0n) throw new Error(`balance ${balance} wei does not cover gas`);

  const tx = await retired.sendTransaction({ to, value, gasLimit, maxFeePerGas, maxPriorityFeePerGas });
  console.log("sent", tx.hash, "gasLimit", gasLimit.toString());
  let rc;
  try { rc = await tx.wait(1); } catch (e) { rc = await provider.getTransactionReceipt(tx.hash); }
  if (!rc || rc.status !== 1) throw new Error(`reverted or not found: ${tx.hash}`);
  const out = {
    purpose: "Sweep remaining Sepolia ETH from the retired (key-exposed) wallet to the current contract owner.",
    txHash: tx.hash, blockNumber: rc.blockNumber, gasLimit: gasLimit.toString(), gasUsed: rc.gasUsed.toString(),
    priorFailedAttempt: { txHash: "0xf9ef9dcee92b9eac903715d0db4687332ff75faff31bcd38397fc1d737ae0e66", status: 0, note: "gasLimit 21000 ran out of gas; no value moved" }, from: retired.address, to,
    valueWei: value.toString(), valueEth: ethers.formatEther(value),
    retiredBalanceAfterWei: (await provider.getBalance(retired.address)).toString(),
    toBalanceAfterEth: ethers.formatEther(await provider.getBalance(to)),
    explorerUrl: `https://sepolia.etherscan.io/tx/${tx.hash}`,
  };
  fs.writeFileSync(path.join(__dirname, "..", "results", "sepolia-v1.1", "retired-wallet-sweep.json"),
    JSON.stringify(out, null, 2) + "\n");
  console.log(JSON.stringify(out, null, 2));
}
main().catch((e) => { console.error(e.shortMessage || e.message); process.exit(1); });
