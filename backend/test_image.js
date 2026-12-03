const http = require('http');
http.get('http://localhost:3000/uploads/products/GLK-3952_1.jpg', (res) => {
  console.log('Status Code:', res.statusCode);
  console.log('Headers:', res.headers);
});
