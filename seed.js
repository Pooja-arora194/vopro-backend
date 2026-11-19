import dotenv from 'dotenv';
import connectDB from './config/db.js';
import Company from './models/Company.js';
import User from './models/User.js';
import Document from './models/Document.js';
import Invoice from './models/Invoice.js';
import CustomerFile from './models/CustomerFile.js';
import InternalNote from './models/InternalNote.js';
import ActivityLog from './models/ActivityLog.js';

dotenv.config();

export const seedDatabase = async () => {
  try {
    const userCount = await User.countDocuments();
    if (userCount > 0) {
      console.log(`[VoPro DB] Database already contains ${userCount} users. Skipping auto-seed.`);
      return;
    }
    console.log('[VoPro DB] Initializing fresh database with VoPro demo records...');

    console.log('Creating VoPro Internal Administration Accounts...');

    // 1. VoPro Super Admin
    const superAdmin = await User.create({
      name: 'Eleanor Vance',
      email: 'admin@vopro.co.uk',
      password: 'VoProAdmin2026!',
      role: 'super_admin',
      phone: '+44 (0) 20 7946 0199',
      jobTitle: 'Head of Customer Operations',
      department: 'Executive Administration',
      status: 'Active'
    });

    // 2. VoPro Account Manager
    const accountManager = await User.create({
      name: 'David Sterling',
      email: 'accounts@vopro.co.uk',
      password: 'VoProStaff2026!',
      role: 'admin',
      phone: '+44 (0) 20 7946 0204',
      jobTitle: 'Senior Client Services Manager',
      department: 'Client Accounts',
      status: 'Active'
    });

    console.log('Creating Customer Companies...');

    // Company 1: Apex Logistics
    const apexCompany = await Company.create({
      companyName: 'Apex Logistics UK Ltd',
      accountNumber: 'VP-CUST-1001',
      industry: 'Freight Forwarding & Supply Chain',
      registrationNumber: 'UK-08492019',
      vatNumber: 'GB 928 3491 80',
      phone: '+44 (0) 121 496 0888',
      website: 'https://apexlogistics.co.uk',
      address: {
        street: '42 Meridian Gate, Logistics Way',
        city: 'Birmingham',
        state: 'West Midlands',
        postalCode: 'B4 6AH',
        country: 'United Kingdom'
      },
      billingContact: {
        name: 'Claire Morris',
        email: 'claire.morris@apexlogistics.co.uk',
        phone: '+44 (0) 121 496 0892',
        address: 'Accounts Payable Dept, 42 Meridian Gate, Birmingham B4 6AH'
      },
      accountStatus: 'Active',
      servicePlan: 'VoPro Enterprise Cloud PBX & Global SIP',
      renewalDate: new Date('2027-03-31'),
      accountManager: {
        name: 'David Sterling',
        email: 'accounts@vopro.co.uk',
        phone: '+44 (0) 20 7946 0204'
      },
      contactHistory: [
        {
          field: 'Account Initialized',
          oldValue: '(New Customer)',
          newValue: 'Apex Logistics UK Ltd (VP-CUST-1001)',
          changedBy: 'Eleanor Vance (super_admin)',
          changedAt: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000),
          changeType: 'ADD'
        },
        {
          field: 'Billing Contact Email',
          oldValue: 'accounts@apexlogistics.co.uk',
          newValue: 'claire.morris@apexlogistics.co.uk',
          changedBy: 'John Davis (customer_admin)',
          changedAt: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000),
          changeType: 'UPDATE'
        }
      ]
    });

    // Customer Users for Apex
    const apexAdminUser = await User.create({
      name: 'John Davis',
      email: 'john.davis@apexlogistics.co.uk',
      password: 'VoProClient2026!',
      role: 'customer_admin',
      company: apexCompany._id,
      phone: '+44 (0) 121 496 0889',
      jobTitle: 'Operations & IT Director',
      department: 'Technology Infrastructure',
      isPrimaryContact: true,
      isBillingContact: false,
      isAuthorizedSignatory: true,
      twoFactorEnabled: false,
      status: 'Active'
    });

    const apexBillingUser = await User.create({
      name: 'Claire Morris',
      email: 'claire.morris@apexlogistics.co.uk',
      password: 'VoProClient2026!',
      role: 'customer_user',
      company: apexCompany._id,
      phone: '+44 (0) 121 496 0892',
      jobTitle: 'Finance Controller',
      department: 'Accounts Payable',
      isPrimaryContact: false,
      isBillingContact: true,
      isAuthorizedSignatory: false,
      twoFactorEnabled: false,
      status: 'Active'
    });

    // Company 2: Nexus Healthcare Solutions
    const nexusCompany = await Company.create({
      companyName: 'Nexus Healthcare Solutions',
      accountNumber: 'VP-CUST-1002',
      industry: 'Healthtech & Clinic Networks',
      registrationNumber: 'UK-09941824',
      vatNumber: 'GB 812 7741 02',
      phone: '+44 (0) 20 7946 0551',
      website: 'https://nexushealth.co.uk',
      address: {
        street: '15 Harley Suite Park, Marylebone',
        city: 'London',
        state: 'Greater London',
        postalCode: 'W1G 9QD',
        country: 'United Kingdom'
      },
      billingContact: {
        name: 'Dr. Michael Chen',
        email: 'michael.chen@nexushealth.co.uk',
        phone: '+44 (0) 20 7946 0553',
        address: 'Finance Division, 15 Harley Suite Park, London W1G 9QD'
      },
      accountStatus: 'Active',
      servicePlan: 'VoPro Mission-Critical Unified Communications & NHS SIP Gateway',
      renewalDate: new Date('2027-06-15'),
      accountManager: {
        name: 'Eleanor Vance',
        email: 'admin@vopro.co.uk',
        phone: '+44 (0) 20 7946 0199'
      },
      contactHistory: [
        {
          field: 'Account Initialized',
          oldValue: '(New Customer)',
          newValue: 'Nexus Healthcare Solutions (VP-CUST-1002)',
          changedBy: 'Eleanor Vance (super_admin)',
          changedAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
          changeType: 'ADD'
        }
      ]
    });

    // Customer User for Nexus
    const nexusAdminUser = await User.create({
      name: 'Sarah Jenkins',
      email: 'sarah.jenkins@nexushealth.co.uk',
      password: 'VoProClient2026!',
      role: 'customer_admin',
      company: nexusCompany._id,
      phone: '+44 (0) 20 7946 0552',
      jobTitle: 'Head of Clinical Systems',
      department: 'Clinical Operations',
      isPrimaryContact: true,
      isBillingContact: false,
      isAuthorizedSignatory: true,
      status: 'Active'
    });

    console.log('Seeding Agreements & Documents...');

    // Apex Documents
    await Document.create([
      {
        title: 'Master Telecommunications Services Agreement (MSA)',
        company: apexCompany._id,
        category: 'Agreement',
        fileName: 'Apex_MSA_2026_Final.pdf',
        originalName: 'Apex_MSA_2026_Final.pdf',
        fileUrl: '/uploads/Apex_MSA_2026_Final.pdf',
        fileSize: 485120,
        fileType: 'application/pdf',
        status: 'Active',
        version: 'v2.1',
        description: 'Primary customer agreement covering 120 SIP channels and unified voice infrastructure.',
        effectiveDate: new Date('2026-01-01'),
        visibleToCustomer: true,
        uploadedBy: superAdmin._id
      },
      {
        title: 'Service Level Agreement (SLA Schedule B - 99.99% Uptime Guarantee)',
        company: apexCompany._id,
        category: 'SLA',
        fileName: 'Apex_SLA_Schedule_B.pdf',
        originalName: 'Apex_SLA_Schedule_B.pdf',
        fileUrl: '/uploads/Apex_SLA_Schedule_B.pdf',
        fileSize: 215400,
        fileType: 'application/pdf',
        status: 'Active',
        version: 'v1.0',
        description: 'Guaranteed 15-minute emergency response and Priority 1 support escalation ladder.',
        effectiveDate: new Date('2026-01-01'),
        visibleToCustomer: true,
        uploadedBy: superAdmin._id
      },
      {
        title: 'VoPro Cloud PBX Multi-Site Amendment 2026',
        company: apexCompany._id,
        category: 'Amendment',
        fileName: 'Apex_CloudPBX_Amendment_v1.pdf',
        originalName: 'Apex_CloudPBX_Amendment_v1.pdf',
        fileUrl: '/uploads/Apex_CloudPBX_Amendment_v1.pdf',
        fileSize: 312000,
        fileType: 'application/pdf',
        status: 'Under Review',
        version: 'v1.1',
        description: 'Expansion amendment adding Heathrow and Manchester logistics depots.',
        effectiveDate: new Date('2026-04-01'),
        visibleToCustomer: true,
        uploadedBy: accountManager._id
      },
      {
        title: 'Internal Risk & Capacity Evaluation Memo',
        company: apexCompany._id,
        category: 'Supporting',
        fileName: 'Apex_Internal_Risk_Assessment.pdf',
        originalName: 'Apex_Internal_Risk_Assessment.pdf',
        fileUrl: '/uploads/Apex_Internal_Risk_Assessment.pdf',
        fileSize: 180000,
        fileType: 'application/pdf',
        status: 'Active',
        version: 'v1.0',
        description: 'Internal VoPro engineering risk model for high-traffic peaks.',
        visibleToCustomer: false, // HIDDEN FROM CUSTOMER
        uploadedBy: superAdmin._id
      }
    ]);

    // Nexus Documents
    await Document.create([
      {
        title: 'VoPro NHS Digital Compliance & Security Deed',
        company: nexusCompany._id,
        category: 'Compliance',
        fileName: 'Nexus_NHS_Data_Compliance_Deed.pdf',
        originalName: 'Nexus_NHS_Data_Compliance_Deed.pdf',
        fileUrl: '/uploads/Nexus_NHS_Data_Compliance_Deed.pdf',
        fileSize: 642000,
        fileType: 'application/pdf',
        status: 'Signed',
        version: 'v3.0',
        description: 'ISO 27001 and Cyber Essentials Plus validated architecture for patient data handling.',
        effectiveDate: new Date('2026-02-15'),
        visibleToCustomer: true,
        uploadedBy: superAdmin._id
      },
      {
        title: 'Emergency Response & Clinical Telephony SLA',
        company: nexusCompany._id,
        category: 'SLA',
        fileName: 'Nexus_Clinical_Telephony_SLA.pdf',
        originalName: 'Nexus_Clinical_Telephony_SLA.pdf',
        fileUrl: '/uploads/Nexus_Clinical_Telephony_SLA.pdf',
        fileSize: 289000,
        fileType: 'application/pdf',
        status: 'Active',
        version: 'v1.2',
        description: 'Zero-downtime dual-redundant link agreement with sub-second failover.',
        effectiveDate: new Date('2026-02-15'),
        visibleToCustomer: true,
        uploadedBy: superAdmin._id
      }
    ]);

    console.log('Seeding Invoices...');

    // Apex Invoices
    await Invoice.create([
      {
        invoiceNumber: 'INV-2026-001',
        company: apexCompany._id,
        invoiceDate: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000),
        dueDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
        amount: 2940.00,
        currency: 'GBP',
        status: 'Paid',
        paidAt: new Date(Date.now() - 32 * 24 * 60 * 60 * 1000),
        items: [
          { description: 'VoPro Enterprise Cloud PBX (120 Seats License)', quantity: 120, unitPrice: 15.00, total: 1800.00 },
          { description: 'Dedicated SIP Trunking 200 Concurrent Channels', quantity: 1, unitPrice: 650.00, total: 650.00 }
        ],
        subtotal: 2450.00,
        tax: 490.00,
        notes: 'Monthly billing for Enterprise Cloud PBX & SIP Trunking. Paid in full via BACS.',
        createdBy: accountManager._id
      },
      {
        invoiceNumber: 'INV-2026-024',
        company: apexCompany._id,
        invoiceDate: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
        dueDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
        amount: 2268.00,
        currency: 'GBP',
        status: 'Due',
        items: [
          { description: 'VoPro Enterprise Cloud PBX Monthly Service Fee', quantity: 120, unitPrice: 15.00, total: 1800.00 },
          { description: 'Outbound Geographic Call Minutes (Tier 1 UK Bundle)', quantity: 1, unitPrice: 90.00, total: 90.00 }
        ],
        subtotal: 1890.00,
        tax: 378.00,
        notes: 'Current billing period. Due in 15 days.',
        createdBy: accountManager._id
      },
      {
        invoiceNumber: 'INV-2026-039',
        company: apexCompany._id,
        invoiceDate: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000),
        dueDate: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
        amount: 888.00,
        currency: 'GBP',
        status: 'Overdue',
        items: [
          { description: 'Polycom VVX Series Hardware Provisioning & Setup', quantity: 4, unitPrice: 185.00, total: 740.00 }
        ],
        subtotal: 740.00,
        tax: 148.00,
        notes: 'Hardware installation at Heathrow facility. Past due by 5 days.',
        createdBy: superAdmin._id
      }
    ]);

    // Nexus Invoices
    await Invoice.create([
      {
        invoiceNumber: 'INV-2026-015',
        company: nexusCompany._id,
        invoiceDate: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000),
        dueDate: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
        amount: 5184.00,
        currency: 'GBP',
        status: 'Paid',
        paidAt: new Date(Date.now() - 18 * 24 * 60 * 60 * 1000),
        items: [
          { description: 'Clinical Call Centre Infrastructure (35 Healthcare Agents)', quantity: 35, unitPrice: 80.00, total: 2800.00 },
          { description: 'Dedicated Dual-Redundant Fibre Line Management', quantity: 1, unitPrice: 1520.00, total: 1520.00 }
        ],
        subtotal: 4320.00,
        tax: 864.00,
        notes: 'Paid via Direct Debit. Direct line to Marylebone Hub.',
        createdBy: superAdmin._id
      },
      {
        invoiceNumber: 'INV-2026-033',
        company: nexusCompany._id,
        invoiceDate: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
        dueDate: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000),
        amount: 5184.00,
        currency: 'GBP',
        status: 'Due',
        items: [
          { description: 'Clinical Call Centre Infrastructure (Monthly)', quantity: 35, unitPrice: 80.00, total: 2800.00 },
          { description: 'Dedicated Dual-Redundant Fibre Line Management', quantity: 1, unitPrice: 1520.00, total: 1520.00 }
        ],
        subtotal: 4320.00,
        tax: 864.00,
        notes: 'Monthly retainer for clinical unified comms. Due next month.',
        createdBy: superAdmin._id
      }
    ]);

    console.log('Seeding Customer Files...');

    await CustomerFile.create([
      {
        company: apexCompany._id,
        uploadedBy: apexAdminUser._id,
        uploaderRole: 'customer',
        uploaderName: 'John Davis',
        fileName: 'Apex_Direct_Debit_Mandate_2026.pdf',
        originalName: 'Apex_Direct_Debit_Mandate_2026.pdf',
        fileUrl: '/uploads/Apex_Direct_Debit_Mandate_2026.pdf',
        fileSize: 320140,
        mimeType: 'application/pdf',
        category: 'Billing & Proof of Address',
        description: 'Signed BACS direct debit mandate for auto-settlement.',
        scanStatus: 'Clean',
        scanDetails: {
          engine: 'VoPro Enterprise ClamGuard Engine v4.2',
          scannedAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000),
          threatSignature: 'Clean (SHA-256 signature verified - 0 threats found)'
        },
        visibleToCustomer: true
      },
      {
        company: apexCompany._id,
        uploadedBy: apexAdminUser._id,
        uploaderRole: 'customer',
        uploaderName: 'John Davis',
        fileName: 'Apex_SIP_Trunking_IP_Whitelist.xlsx',
        originalName: 'Apex_SIP_Trunking_IP_Whitelist.xlsx',
        fileUrl: '/uploads/Apex_SIP_Trunking_IP_Whitelist.xlsx',
        fileSize: 145000,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        category: 'SIP Trunking Config',
        description: 'Static IP addresses for Birmingham and Heathrow SBC gateways.',
        scanStatus: 'Clean',
        scanDetails: {
          engine: 'VoPro Enterprise ClamGuard Engine v4.2',
          scannedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
          threatSignature: 'Clean (SHA-256 signature verified - 0 threats found)'
        },
        visibleToCustomer: true
      },
      {
        company: apexCompany._id,
        uploadedBy: superAdmin._id,
        uploaderRole: 'vopro_admin',
        uploaderName: 'Eleanor Vance',
        fileName: 'VoPro_Apex_Provisioning_Checklist.pdf',
        originalName: 'VoPro_Apex_Provisioning_Checklist.pdf',
        fileUrl: '/uploads/VoPro_Apex_Provisioning_Checklist.pdf',
        fileSize: 210000,
        mimeType: 'application/pdf',
        category: 'General Correspondence',
        description: 'Technical provisioning sign-off document provided by VoPro engineers.',
        scanStatus: 'Clean',
        scanDetails: {
          engine: 'VoPro Enterprise ClamGuard Engine v4.2',
          scannedAt: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
          threatSignature: 'Clean (SHA-256 signature verified - 0 threats found)'
        },
        visibleToCustomer: true
      }
    ]);

    console.log('Seeding Private Internal Account Notes (Staff-only)...');

    await InternalNote.create([
      {
        company: apexCompany._id,
        author: superAdmin._id,
        authorName: 'Eleanor Vance',
        category: 'Credit & Billing Risk',
        priority: 'Normal',
        title: 'Initial Onboarding & Credit Verification Passed',
        content: 'Experian commercial credit check passed with A-tier rating (£75k credit line approved). Customer has set up Direct Debit through Barclays.',
        pinned: true,
        createdAt: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000)
      },
      {
        company: apexCompany._id,
        author: accountManager._id,
        authorName: 'David Sterling',
        category: 'Technical Infrastructure',
        priority: 'High',
        title: 'Peak Season Voice Capacity Review',
        content: 'John Davis mentioned Black Friday & Christmas logistics surge will require an additional 50 burst SIP channels. Planned for setup in October 2026.',
        pinned: false,
        createdAt: new Date(Date.now() - 18 * 24 * 60 * 60 * 1000),
        amendments: [
          {
            amendedBy: accountManager._id,
            amendedByName: 'David Sterling',
            previousContent: 'Surge planned for November. Needs confirmation.',
            amendedAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
            reason: 'Refined schedule after phone sync with John Davis'
          }
        ]
      },
      {
        company: apexCompany._id,
        author: superAdmin._id,
        authorName: 'Eleanor Vance',
        category: 'Commercial',
        priority: 'Normal',
        title: 'Quarterly Executive Review Notes',
        content: 'Met with MD at Birmingham office. Highly satisfied with 99.99% uptime. Interested in integrating Microsoft Teams Direct Routing in Q1 next year.',
        pinned: false,
        createdAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
      },
      {
        company: nexusCompany._id,
        author: superAdmin._id,
        authorName: 'Eleanor Vance',
        category: 'Compliance',
        priority: 'Urgent',
        title: 'NHS Information Governance Security Protocol',
        content: 'All clinical voice traffic routed via NHS encrypted SIP trunking. No call recordings to be stored on public cloud. Strict 24/7 priority line assigned.',
        pinned: true,
        createdAt: new Date(Date.now() - 25 * 24 * 60 * 60 * 1000)
      }
    ]);

    console.log('Seeding Chronological Account Activity Logs...');

    await ActivityLog.create([
      {
        company: apexCompany._id,
        actionType: 'DOCUMENT_UPLOADED',
        title: 'Master Agreement Published',
        description: 'VoPro Admin Eleanor Vance published Master Telecommunications Services Agreement (v2.1).',
        performedBy: { userId: superAdmin._id, name: 'Eleanor Vance', email: 'admin@vopro.co.uk', role: 'super_admin' },
        createdAt: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000),
        visibleToCustomer: true
      },
      {
        company: apexCompany._id,
        actionType: 'INVOICE_ADDED',
        title: 'Invoice INV-2026-001 Issued',
        description: 'Invoice INV-2026-001 for £2,940.00 generated by David Sterling.',
        performedBy: { userId: accountManager._id, name: 'David Sterling', email: 'accounts@vopro.co.uk', role: 'admin' },
        createdAt: new Date(Date.now() - 35 * 24 * 60 * 60 * 1000),
        visibleToCustomer: true
      },
      {
        company: apexCompany._id,
        actionType: 'CUSTOMER_FILE_RECEIVED',
        title: 'Direct Debit Mandate Uploaded',
        description: 'John Davis uploaded Apex_Direct_Debit_Mandate_2026.pdf.',
        performedBy: { userId: apexAdminUser._id, name: 'John Davis', email: 'john.davis@apexlogistics.co.uk', role: 'customer_admin' },
        createdAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000),
        visibleToCustomer: true
      },
      {
        company: apexCompany._id,
        actionType: 'CONTACT_INFO_CHANGED',
        title: 'Billing Contact Updated',
        description: 'John Davis updated billing contact email to claire.morris@apexlogistics.co.uk.',
        performedBy: { userId: apexAdminUser._id, name: 'John Davis', email: 'john.davis@apexlogistics.co.uk', role: 'customer_admin' },
        createdAt: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000),
        visibleToCustomer: true
      },
      {
        company: apexCompany._id,
        actionType: 'INVOICE_ADDED',
        title: 'Invoice INV-2026-024 Issued',
        description: 'Invoice INV-2026-024 for £2,268.00 generated by David Sterling. Due date: in 15 days.',
        performedBy: { userId: accountManager._id, name: 'David Sterling', email: 'accounts@vopro.co.uk', role: 'admin' },
        createdAt: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
        visibleToCustomer: true
      },
      {
        company: apexCompany._id,
        actionType: 'INTERNAL_NOTE_ADDED',
        title: 'Internal Account Note Added',
        description: 'David Sterling recorded a private note regarding Black Friday capacity planning.',
        performedBy: { userId: accountManager._id, name: 'David Sterling', email: 'accounts@vopro.co.uk', role: 'admin' },
        createdAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
        visibleToCustomer: false // Internal note action NEVER visible to customer
      },
      {
        company: apexCompany._id,
        actionType: 'CUSTOMER_FILE_RECEIVED',
        title: 'SIP Trunking Config Uploaded',
        description: 'John Davis uploaded Apex_SIP_Trunking_IP_Whitelist.xlsx.',
        performedBy: { userId: apexAdminUser._id, name: 'John Davis', email: 'john.davis@apexlogistics.co.uk', role: 'customer_admin' },
        createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
        visibleToCustomer: true
      },
      {
        company: apexCompany._id,
        actionType: 'USER_LOGIN',
        title: 'Customer Portal Login',
        description: 'John Davis logged in to the customer portal.',
        performedBy: { userId: apexAdminUser._id, name: 'John Davis', email: 'john.davis@apexlogistics.co.uk', role: 'customer_admin' },
        createdAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
        visibleToCustomer: true
      }
    ]);

    console.log('=======================================================');
    console.log(' VoPro Customer Portal Demo Data Seeded Successfully!');
    console.log('=======================================================');
    console.log('1. VoPro Administration Accounts:');
    console.log('   - Eleanor Vance (Super Admin): admin@vopro.co.uk / VoProAdmin2026!');
    console.log('   - David Sterling (Account Mgr): accounts@vopro.co.uk / VoProStaff2026!');
    console.log('2. Customer Accounts (Apex Logistics UK Ltd):');
    console.log('   - John Davis (Customer Admin): john.davis@apexlogistics.co.uk / VoProClient2026!');
    console.log('   - Claire Morris (Billing Contact): claire.morris@apexlogistics.co.uk / VoProClient2026!');
    console.log('3. Customer Accounts (Nexus Healthcare Solutions):');
    console.log('   - Sarah Jenkins (Customer Admin): sarah.jenkins@nexushealth.co.uk / VoProClient2026!');
    console.log('=======================================================');
  } catch (error) {
    console.error('Seeding error:', error);
  }
};

if (process.argv[1] && (process.argv[1].endsWith('seed.js') || process.argv[1].includes('seed'))) {
  connectDB().then(() => {
    seedDatabase().then(() => process.exit(0)).catch(() => process.exit(1));
  });
}

