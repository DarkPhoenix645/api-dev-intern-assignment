import mongoose from 'mongoose';

// Define the document interface
export interface IUser extends mongoose.Document {
  name: string;
  deactivated: boolean;
  email: string;
  password: string;
  authLevel: number;
  otp: string;
  otpExpires: number;
  createdAt: Date;
  updatedAt: Date;
}

// Define the model interface with static methods
export interface UserModel extends mongoose.Model<IUser> {
  login(email: string, password: string): Promise<IUser>;
}

const userSchema = new mongoose.Schema<IUser>(
  {
    name: { type: String, required: true },
    deactivated: { type: Boolean, default: false },
    otp: { type: String },
    otpExpires: { type: Number },
    authLevel: { type: Number, default: 1 },
    email: {
      type: String,
      unique: true,
      required: true,
      validate: {
        validator: (v: string) => /.+@.+\..+/.test(v),
        message: (props: any) => `${props.value} is not a valid email!`,
      },
    },
    password: { type: String, required: true },
  },
  { timestamps: true },
);

const User = mongoose.model<IUser, UserModel>('User', userSchema);
export default User;
