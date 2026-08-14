const { buildModule } = require("@nomicfoundation/hardhat-ignition/modules");

module.exports = buildModule("DeliveryContractModule", (m) => {
  const deliveryContract = m.contract("DeliveryContract");

  return { deliveryContract };
});
