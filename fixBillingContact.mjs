import mongoose from 'mongoose';

await mongoose.connect('mongodb://127.0.0.1:27017/vopro_portal');

const Company = mongoose.model('Company', new mongoose.Schema({}, { strict: false }));

// Clear billingContact for all companies where it was incorrectly set
const result = await Company.updateMany(
  {},
  {
    $set: {
      'billingContact.name': '',
      'billingContact.email': '',
      'billingContact.phone': '',
      'billingContact.address': '',
      'billingContactSet': false,
      'phone': '',
      'mainContactEmail': '',
      'mainContactSet': false,
    }
  }
);

console.log(`Updated ${result.modifiedCount} companies — billing contact and main contact cleared.`);
await mongoose.disconnect();
process.exit(0);
