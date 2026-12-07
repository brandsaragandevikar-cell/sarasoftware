'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

/** Lets the floating WhatsApp button include the current product's name, SKU and link. */
type ProductInfo = { name: string; sku?: string } | null;
type Ctx = { product: ProductInfo; setProduct: (p: ProductInfo) => void };

const ProductCtx = createContext<Ctx>({ product: null, setProduct: () => {} });

export function ProductContextProvider({ children }: { children: ReactNode }) {
  const [product, setProduct] = useState<ProductInfo>(null);
  return <ProductCtx.Provider value={{ product, setProduct }}>{children}</ProductCtx.Provider>;
}

export function useProductContext(): ProductInfo {
  return useContext(ProductCtx).product;
}

/** Rendered on product pages to register the current product while the page is open. */
export function RegisterProduct({ name, sku }: { name: string; sku?: string }) {
  const { setProduct } = useContext(ProductCtx);
  useEffect(() => {
    setProduct({ name, sku });
    return () => setProduct(null);
  }, [name, sku, setProduct]);
  return null;
}
