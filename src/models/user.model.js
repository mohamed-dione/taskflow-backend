const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');


const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, trim: true, lowercase: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['USER', 'ADMIN'], default: 'USER' }
}, { timestamps: true });

// Middleware Mongoose pour hacher le mot de passe avant la sauvegarde
userSchema.pre('save', async function () {
  // Ne hache le mot de passe que s'il a été modifié (ou lors de la création)
  if (!this.isModified('password')) return;
  
    const saltRounds = 10;
    this.password = await bcrypt.hash(this.password, saltRounds);
});

// Méthode pour comparer le mot de passe lors du login
userSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('User', userSchema);