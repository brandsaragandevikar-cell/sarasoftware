/** The products Excel of the Download button on the Products page: every detail of the Edit Product screen, ready to upload again. */

export function productsExcelRequest(ids: string[], token: string): { path: string; init: RequestInit } {
  return {
    path: '/admin/products/import/export',
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ product_ids: ids }),
    },
  };
}

export const productsExcelName = (now = new Date()) => `products-${now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })}.xlsx`;

/** Asks the server for the Excel of these products and saves it. */
export async function downloadProductsExcel(apiBase: string, ids: string[], token: string): Promise<void> {
  const { path, init } = productsExcelRequest(ids, token);
  const res = await fetch(`${apiBase}${path}`, init).catch(() => {
    throw new Error('The server could not be reached. Please try again.');
  });
  if (!res.ok) {
    const json = await res.json().catch(() => null);
    throw new Error(json?.message || `The Excel could not be made (${res.status})`);
  }
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = productsExcelName();
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
