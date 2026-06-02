import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("DeliveryContractModule", (m) => {
  const deliveryContract = m.contract("DeliveryContract");

  return { deliveryContract };
});
