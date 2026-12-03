const http = require('http');
http.get('http://localhost:3000/api/products?limit=50', (res) => {
  let data = '';
  res.on('data', (chunk) => { data += chunk; });
  res.on('end', () => {
    const json = JSON.parse(data);
    const products = json.data.data;
    products.forEach(p => console.log(p.sku, p.images));
  });
});
