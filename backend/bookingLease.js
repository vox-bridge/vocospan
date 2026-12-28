const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const schema = new mongoose.Schema({
  _id: String, owner: String, expiresAt: Date
}, { versionKey: false });
const Lease = mongoose.models.BookingLease || mongoose.model('BookingLease', schema);

// Coordinate booking changes across processes sharing the same database.
async function withBookingLease(work) {
  const owner = randomUUID();
  const deadline = Date.now() + 15000;
  while (true) {
    try {
      const now = new Date();
      const lease = await Lease.findOneAndUpdate(
        { _id: 'booking', $or: [{ expiresAt: { $lte: now } }, { owner }] },
        { $set: { owner, expiresAt: new Date(+now + 60000) } },
        { upsert: true, new: true }
      );
      if (lease?.owner === owner) break;
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
    if (Date.now() >= deadline) {
      const error = new Error('Booking is busy. Please try again.');
      error.bookingBusy = true;
      throw error;
    }
    await delay(100 + Math.random() * 150);
  }
  const renewal = setInterval(() => {
    Lease.updateOne({ _id: 'booking', owner }, { $set: { expiresAt: new Date(Date.now() + 60000) } })
      .catch(error => console.warn('Booking lease renewal failed:', error.message));
  }, 10000);
  renewal.unref();
  try { return await work(); }
  finally {
    clearInterval(renewal);
    await Lease.deleteOne({ _id: 'booking', owner }).catch(error => console.warn('Booking lease release failed:', error.message));
  }
}
module.exports = { withBookingLease };
