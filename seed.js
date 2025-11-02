// seed.js - add 3 example products
const sqlite3 = require('sqlite3').verbose();
const { open } = require('sqlite');
(async () => {
  const db = await open({ filename: './db.sqlite', driver: sqlite3.Database });
  await db.exec(`DELETE FROM products;`);
  const products = [
    {
      title: 'Contoh Produk A',
      description: 'Deskripsi singkat produk A.',
      price: 'Rp 99.000',
      images: JSON.stringify(['/uploads/sample1.jpg','/uploads/sample2.jpg']),
      affiliate_links: JSON.stringify({ shopee: 'https://shopee.example/productA', tiktok: 'https://tiktok.example/productA' })
    },
    {
      title: 'Contoh Produk B',
      description: 'Deskripsi singkat produk B.',
      price: 'Rp 149.000',
      images: JSON.stringify(['/uploads/sample3.jpg']),
      affiliate_links: JSON.stringify({ shopee: 'https://shopee.example/productB' })
    },
    {
      title: 'Contoh Produk C',
      description: 'Deskripsi singkat produk C.',
      price: 'Rp 59.000',
      images: JSON.stringify(['/uploads/sample4.jpg','/uploads/sample5.jpg']),
      affiliate_links: JSON.stringify({ tiktok: 'https://tiktok.example/productC' })
    }
  ];
  for (const p of products) {
    await db.run('INSERT INTO products (title,description,price,images,affiliate_links) VALUES (?,?,?,?,?)', [p.title,p.description,p.price,p.images,p.affiliate_links]);
  }
  console.log('Seeded products.');
  process.exit(0);
})();
