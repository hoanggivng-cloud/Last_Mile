# Last Mile Frontend

Frontend React + Vite cho `DeliveryContract`. Giao dien ket noi MetaMask, doc
du lieu contract local va hien cac man hinh theo role: Buyer, Seller, Shipper,
Admin.

## Chuc nang chinh

- Buyer tao order, xac nhan giao hang, mo dispute, nop bang chung va claim timeout.
- Seller gan shipper cho order cua minh.
- Shipper nhan don, danh dau da giao, nop bang chung va rut tien.
- Admin xem tat ca order, xu ly dispute va claim dispute timeout.

## Yeu cau

- Contract local dang chay tren EVM chain id `31337`.
- MetaMask hoac vi EVM injected vao browser.
- Contract address mac dinh nam trong `src/hooks/useDeliveryContract.ts`.

## Lenh su dung

Cai dependency:

```bash
npm install
```

Chay dev server:

```bash
npm run dev
```

Kiem tra lint:

```bash
npm run lint
```

Build production:

```bash
npm run build
```

## Ghi chu

Neu deploy contract ra dia chi khac, cap nhat `contractAddress` trong:

```text
src/hooks/useDeliveryContract.ts
```
