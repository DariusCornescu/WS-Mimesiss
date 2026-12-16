import mongoose, { Schema } from 'mongoose'

const schema = new Schema({
  name: { type: String, required: true, maxlength: 120 },
  email: { type: String, required: true, maxlength: 200 },
  interest: { type: String, enum: ['volunteer', 'participate', 'idea'], required: true },
  message: { type: String, required: true, maxlength: 2000 },
  status: { type: String, enum: ['new', 'handled'], default: 'new' },
}, { timestamps: true })

schema.index({ status: 1, createdAt: -1 })
export const ContactMessageModel = mongoose.models.ContactMessage || mongoose.model('ContactMessage', schema)
