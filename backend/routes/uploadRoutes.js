const express = require('express');
const router = express.Router();
const multer = require('multer');
const xlsx = require('xlsx');
const path = require('path');
const auth = require('../middleware/auth');
const Lead = require('../models/Lead');
const Agent = require('../models/Agent');


const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/');
  },
  filename: function (req, file, cb) {
    cb(null, Date.now() + '-' + file.originalname);
  },
});


const fileFilter = (req, file, cb) => {
  const allowedTypes = ['.csv', '.xlsx', '.xls'];
  const ext = path.extname(file.originalname);
  if (allowedTypes.includes(ext)) cb(null, true);
  else cb(new Error('Only CSV/XLSX/XLS files are allowed'), false);
};

const upload = multer({ storage, fileFilter });


router.post('/', auth, upload.single('file'), async (req, res) => {
  try {
    const file = req.file;
    const workbook = xlsx.readFile(file.path);
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const data = xlsx.utils.sheet_to_json(sheet);

    if (data.length === 0) {
      return res.status(400).json({ message: "File is empty" });
    }

    const agents = await Agent.find();
    if (agents.length === 0) return res.status(400).json({ message: "No agents found" });

    const perAgent = Math.floor(data.length / agents.length);
    let remaining = data.length % agents.length;
    let index = 0;

    for (let i = 0; i < agents.length; i++) {
      const count = perAgent + (remaining > 0 ? 1 : 0);
      const leadsToAssign = data.slice(index, index + count).map(d => ({
        firstName: d.FirstName,
        phone: d.Phone,
        notes: d.Notes,
        agentId: agents[i]._id
      }));
      await Lead.insertMany(leadsToAssign);
      index += count;
      if (remaining > 0) remaining--;
    }

    res.json({ message: "Leads distributed successfully" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});


router.get('/leads', auth, async (req, res) => {
  try {
    const leads = await Lead.find().populate('agentId', 'name email');
    const grouped = {};

    leads.forEach(lead => {
      const agentName = lead.agentId.name;
      if (!grouped[agentName]) grouped[agentName] = [];
      grouped[agentName].push({
        firstName: lead.firstName,
        phone: lead.phone,
        notes: lead.notes
      });
    });

    res.json(grouped);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
