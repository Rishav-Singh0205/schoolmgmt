 const mongoose = require('mongoose');
const dns = require('dns');

// "querySrv ECONNREFUSED" = your network/ISP/router blocks the DNS SRV lookup that MongoDB Atlas
// (mongodb+srv://) needs. Using public DNS servers for that lookup fixes it.
// Set DNS_SERVERS= (empty) in .env to use your system DNS instead.
function usePublicDns(uri) {
  if (!/^mongodb\+srv:/.test(uri)) return;
  const list = (process.env.DNS_SERVERS === undefined ? '8.8.8.8,1.1.1.1' : process.env.DNS_SERVERS)
    .split(',').map(s => s.trim()).filter(Boolean);
  if (list.length) dns.setServers(list);
}

function hint(msg) {
  if (/querySrv|ENOTFOUND|ESERVFAIL/i.test(msg))
    return 'DNS problem: change your computer/router DNS to 8.8.8.8 and 1.1.1.1, turn off VPN, or use the non-SRV (mongodb://) connection string from Atlas.';
  if (/ECONNREFUSED/i.test(msg))
    return 'Connection refused: if you use local MongoDB, start the MongoDB service. If you use Atlas, see the DNS tip above.';
  if (/Server selection timed out|ReplicaSetNoPrimary|whitelist|ETIMEDOUT/i.test(msg))
    return 'Atlas blocked the connection: in Atlas > Network Access add your IP (or 0.0.0.0/0 for testing), and check your internet.';
  if (/bad auth|Authentication failed/i.test(msg))
    return 'Wrong database username/password in MONGO_URI. Special characters in the password must be URL-encoded (@ becomes %40).';
  return '';
}

module.exports = async () => {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    console.error('MONGO_URI is missing. Copy backend/.env.example to backend/.env and set MONGO_URI.');
    process.exit(1);
  }
  usePublicDns(uri);
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
    console.log('MongoDB connected');
  } catch (e) {
    console.error('MongoDB connection failed:', e.message);
    const h = hint(e.message);
    if (h) console.error('Tip:', h);
    process.exit(1);
  }
};