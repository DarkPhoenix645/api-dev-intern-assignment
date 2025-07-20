"use client";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { BarChart, Activity, Users } from "lucide-react";
import { useAuth } from "./layout";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useForm } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api";
import { Eye, EyeOff, X } from "lucide-react";
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from "@/components/ui/form";
import { motion } from "framer-motion";
import { AnimatePresence } from "framer-motion";
import { sendAnalyticsEvent, sendHeartbeat } from "@/lib/analytics";
import { getCookie } from "@/lib/utils";

export default function Home() {
  const { user, setUser, loading: authLoading } = useAuth(); // Destructure loading from useAuth
  const router = useRouter();
  const [showFeatures, setShowFeatures] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const [showRegister, setShowRegister] = useState(false);
  // Login form state
  const [loadingLogin, setLoadingLogin] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const loginForm = useForm({
    mode: "onTouched",
    defaultValues: { email: "", password: "" },
  });
  const otpForm = useForm({
    mode: "onTouched",
    defaultValues: { email: "", otp: "" },
  });
  // Register form state
  const registerForm = useForm({
    mode: "onTouched",
    defaultValues: { name: "", email: "", password: "", confirmPassword: "" },
  });
  const [loadingRegister, setLoadingRegister] = useState(false);
  // 1. Add show/hide password state for register form
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [showRegisterConfirmPassword, setShowRegisterConfirmPassword] =
    useState(false);
  // Add authLevel toggle state
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    document.body.classList.add("landing-scroll-lock");
    document.documentElement.classList.add("landing-scroll-lock");
    // Send pageview event on mount if logged in
    if (user) {
      sendAnalyticsEvent({ type: "pageview", page: "/" });
    }
    // Heartbeat every 25 minutes
    let heartbeatInterval: NodeJS.Timeout | undefined;
    if (user && getCookie("sessionId")) {
      heartbeatInterval = setInterval(() => {
        sendHeartbeat();
      }, 25 * 60 * 1000);
    }
    return () => {
      document.body.classList.remove("landing-scroll-lock");
      document.documentElement.classList.remove("landing-scroll-lock");
      if (heartbeatInterval) clearInterval(heartbeatInterval);
    };
  }, [user]);

  async function onPasswordLogin(data: any) {
    setLoadingLogin(true);
    try {
      const res = await apiFetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: data.email, password: data.password }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || "Login failed");
      }
      let user = await res.json();
      user = user.redactedUser;
      setUser(user);
      toast.success("Login successful!");
      setShowLogin(false);
    } catch (e: unknown) {
      toast.error((e as Error).message);
    } finally {
      setLoadingLogin(false);
    }
  }
  async function onSendOtp(data: any) {
    setLoadingLogin(true);
    try {
      const res = await apiFetch("/api/auth/gen-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: data.email }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || "Failed to send OTP");
      }
      setOtpSent(true);
      toast.success("OTP sent to your email.");
    } catch (e: unknown) {
      toast.error((e as Error).message);
    } finally {
      setLoadingLogin(false);
    }
  }
  async function onOtpLogin(data: any) {
    setLoadingLogin(true);
    try {
      const res = await apiFetch("/api/auth/login-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: data.email, otp: data.otp }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || "OTP login failed");
      }
      let user = await res.json();
      user = user.redactedUser;
      toast.success("Login successful!");
      setShowLogin(false);
    } catch (e: unknown) {
      toast.error((e as Error).message);
    } finally {
      setLoadingLogin(false);
    }
  }
  async function onRegister(data: any) {
    if (data.password !== data.confirmPassword) {
      registerForm.setError("confirmPassword", {
        message: "Passwords do not match",
      });
      return;
    }
    setLoadingRegister(true);
    try {
      const res = await apiFetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.name,
          email: data.email,
          password: data.password,
          authLevel: isAdmin ? 0 : 1,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || "Registration failed");
      }
      toast.success("Registration successful! Please login.");
      setShowRegister(false);
      setShowLogin(true);
    } catch (e: unknown) {
      toast.error((e as Error).message);
    } finally {
      setLoadingRegister(false);
    }
  }

  // Combine local loading states with the authentication loading state
  const loading = loadingLogin || loadingRegister || authLoading;

  return (
    <div
      className={`relative min-h-screen w-full flex flex-col items-center justify-center bg-gradient-to-b from-[#090a1a] to-[#1e293b] text-foreground md:overflow-hidden md:min-h-screen ${
        showLogin || showRegister || showFeatures
          ? "overflow-hidden"
          : "overflow-auto"
      } min-h-0`}
    >
      {/* Animated Glowing Gradient Background Shapes */}
      <div className="absolute inset-0 z-0 pointer-events-none select-none">
        <motion.div
          className="absolute w-[60vw] h-[60vw] bg-gradient-to-br from-[#6366f1] to-[#a21caf] opacity-30 blur-3xl left-[-20vw] top-[-10vw] rounded-full"
          animate={{
            scale: [1, 1.1, 1],
            x: [0, 40, 0],
            y: [0, 30, 0],
            rotate: [0, 10, -10, 0],
          }}
          transition={{
            duration: 16,
            repeat: Infinity,
            repeatType: "mirror",
            ease: "easeInOut",
          }}
        />
        <motion.div
          className="absolute w-[50vw] h-[50vw] bg-gradient-to-tr from-[#f472b6] to-[#6366f1] opacity-20 blur-2xl right-[-15vw] top-[20vw] rounded-full"
          animate={{
            scale: [1, 1.08, 1],
            x: [0, -30, 0],
            y: [0, -20, 0],
            rotate: [0, -10, 10, 0],
          }}
          transition={{
            duration: 18,
            repeat: Infinity,
            repeatType: "mirror",
            ease: "easeInOut",
          }}
        />
        <motion.div
          className="absolute w-[40vw] h-[40vw] bg-gradient-to-tl from-[#a21caf] to-[#f472b6] opacity-25 blur-2xl left-[20vw] bottom-[-15vw] rounded-full"
          animate={{
            scale: [1, 1.12, 1],
            x: [0, 20, 0],
            y: [0, 25, 0],
            rotate: [0, 8, -8, 0],
          }}
          transition={{
            duration: 20,
            repeat: Infinity,
            repeatType: "mirror",
            ease: "easeInOut",
          }}
        />
      </div>
      {/* Hero Section */}
      <main className="relative z-10 flex flex-col items-center justify-center w-full h-screen max-h-screen px-4">
        <div className="mb-8 text-center">
          <div className="inline-flex items-center gap-2 mb-4">
            <BarChart className="w-8 h-8 opacity-80 text-primary" />
            <Activity className="w-8 h-8 opacity-80 text-primary" />
            <Users className="w-8 h-8 opacity-80 text-primary" />
          </div>
          <h1 className="text-5xl md:text-6xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-primary to-accent mb-4">
            Real-Time Visitor Analytics
          </h1>
          <p className="text-lg md:text-xl text-muted-foreground max-w-xl mx-auto mb-6">
            Instantly track and visualize your website visitors. See live
            updates, session journeys, and real-time stats on a beautiful
            dashboard. Fast, secure, and built for developers.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center mb-4">
            {/* Display loading spinner or nothing if authLoading is true */}
            {authLoading ? (
              <div className="text-muted-foreground">
                Loading user status...
              </div>
            ) : user && typeof user.authLevel !== "undefined" ? (
              <>
                <Button
                  variant="outline"
                  size="lg"
                  className="px-8 py-4 text-lg font-semibold border-primary text-primary bg-transparent hover:bg-primary/10"
                  onClick={async () => {
                    await sendAnalyticsEvent({
                      type: "click",
                      page: "/",
                      metadata: { buttonText: "Go to Example Page One" },
                    });
                    router.push("/example-one");
                  }}
                >
                  Go to Example Page One
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  className="px-8 py-4 text-lg font-semibold border-primary text-primary bg-transparent hover:bg-primary/10"
                  onClick={async () => {
                    await sendAnalyticsEvent({
                      type: "click",
                      page: "/",
                      metadata: { buttonText: "Go to Example Page Two" },
                    });
                    router.push("/example-two");
                  }}
                >
                  Go to Example Page Two
                </Button>
                {user.authLevel === 0 && (
                  <Button
                    size="lg"
                    className="px-8 py-4 text-lg font-semibold shadow-xl bg-gradient-to-r from-primary to-secondary text-white border-0"
                    onClick={async () => {
                      await sendAnalyticsEvent({
                        type: "click",
                        page: "/",
                        metadata: { buttonText: "Go to Dashboard" },
                      });
                      router.push("/dashboard");
                    }}
                  >
                    Go to Dashboard
                  </Button>
                )}
              </>
            ) : (
              <>
                <Button
                  size="lg"
                  className="px-8 py-4 text-lg font-semibold shadow-xl bg-gradient-to-r from-primary to-secondary text-white border-0"
                  onClick={() => setShowRegister(true)}
                >
                  Get Started
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  className="px-8 py-4 text-lg font-semibold border-primary text-primary bg-transparent hover:bg-primary/10"
                  onClick={() => setShowLogin(true)}
                >
                  Login
                </Button>
              </>
            )}
          </div>
        </div>
        {/* Login Modal */}
        <AnimatePresence>
          {showLogin && (
            <motion.div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
              onClick={() => setShowLogin(false)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: "easeInOut" }}
            >
              <motion.div
                className="bg-card-glass/90 rounded-2xl shadow-2xl w-full max-w-md md:p-10 p-4 flex flex-col gap-6 relative max-w-sm mx-2 border border-border backdrop-blur-2xl"
                style={{ boxShadow: "0 8px 32px 0 rgba(31, 38, 135, 0.37)" }}
                onClick={(e) => e.stopPropagation()}
                initial={{ y: 64, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 64, opacity: 0 }}
                transition={{ duration: 0.22, ease: "easeInOut" }}
              >
                <button
                  className="absolute right-4 top-4 text-muted-foreground hover:text-foreground bg-black/30 rounded-full p-2 transition-colors focus:outline-none focus:ring-2 focus:ring-primary"
                  style={{ boxShadow: "0 2px 8px 0 rgba(0,0,0,0.12)" }}
                  onClick={() => setShowLogin(false)}
                  aria-label="Close login modal"
                >
                  <X className="w-7 h-7" />
                </button>
                <h2 className="text-2xl font-bold text-center text-white mb-2">
                  Login
                </h2>
                <Tabs defaultValue="password" className="w-full">
                  <TabsList className="w-full mb-6">
                    <TabsTrigger value="password" className="w-1/2">
                      Password
                    </TabsTrigger>
                    <TabsTrigger value="otp" className="w-1/2">
                      OTP
                    </TabsTrigger>
                  </TabsList>
                  <TabsContent value="password">
                    <Form {...loginForm}>
                      <form
                        onSubmit={loginForm.handleSubmit(onPasswordLogin)}
                        className="space-y-6"
                      >
                        <FormField
                          control={loginForm.control}
                          name="email"
                          rules={{ required: "Email is required" }}
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Email</FormLabel>
                              <FormControl>
                                <Input
                                  type="email"
                                  autoComplete="email"
                                  placeholder="Email"
                                  {...field}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={loginForm.control}
                          name="password"
                          rules={{ required: "Password is required" }}
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Password</FormLabel>
                              <FormControl>
                                <div className="relative">
                                  <Input
                                    type={showPassword ? "text" : "password"}
                                    autoComplete="current-password"
                                    placeholder="Password"
                                    {...field}
                                  />
                                  <button
                                    type="button"
                                    tabIndex={-1}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                    onClick={() => setShowPassword((v) => !v)}
                                    aria-label={
                                      showPassword
                                        ? "Hide password"
                                        : "Show password"
                                    }
                                  >
                                    {showPassword ? (
                                      <EyeOff className="w-5 h-5" />
                                    ) : (
                                      <Eye className="w-5 h-5" />
                                    )}
                                  </button>
                                </div>
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <Button
                          type="submit"
                          className="w-full"
                          disabled={loadingLogin}
                        >
                          {loadingLogin ? "Logging in..." : "Login"}
                        </Button>
                      </form>
                    </Form>
                  </TabsContent>
                  <TabsContent value="otp">
                    <Form {...otpForm}>
                      <form
                        onSubmit={
                          otpSent
                            ? otpForm.handleSubmit(onOtpLogin)
                            : otpForm.handleSubmit(onSendOtp)
                        }
                        className="space-y-6"
                      >
                        <FormField
                          control={otpForm.control}
                          name="email"
                          rules={{ required: "Email is required" }}
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Email</FormLabel>
                              <FormControl>
                                <Input
                                  type="email"
                                  autoComplete="email"
                                  placeholder="Email"
                                  {...field}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        {otpSent && (
                          <FormField
                            control={otpForm.control}
                            name="otp"
                            rules={{
                              required: "OTP is required",
                              pattern: {
                                value: /^[A-Za-z0-9]{6}$/,
                                message:
                                  "OTP must be 6 alphanumeric characters",
                              },
                              minLength: {
                                value: 6,
                                message: "OTP must be 6 characters",
                              },
                              maxLength: {
                                value: 6,
                                message: "OTP must be 6 characters",
                              },
                            }}
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>OTP</FormLabel>
                                <FormControl>
                                  <div className="flex gap-2">
                                    {[...Array(6)].map((_, i) => (
                                      <input
                                        key={i}
                                        type="text"
                                        inputMode="text"
                                        maxLength={1}
                                        pattern="[A-Za-z0-9]"
                                        className="w-10 h-12 text-center text-xl rounded border border-input bg-muted focus:border-primary outline-none transition-colors"
                                        value={field.value?.[i] || ""}
                                        onChange={(e) => {
                                          let val = e.target.value.replace(
                                            /[^A-Za-z0-9]/g,
                                            ""
                                          );
                                          if (val.length > 1) {
                                            // If user pasted, distribute across boxes
                                            const arr = val
                                              .split("")
                                              .slice(0, 6);
                                            field.onChange(arr.join(""));
                                          } else {
                                            const arr = (
                                              field.value || ""
                                            ).split("");
                                            arr[i] = val;
                                            const newVal = arr
                                              .join("")
                                              .slice(0, 6);
                                            field.onChange(newVal);
                                          }
                                        }}
                                        onPaste={(e) => {
                                          const paste = e.clipboardData
                                            .getData("text")
                                            .replace(/[^A-Za-z0-9]/g, "")
                                            .slice(0, 6);
                                          field.onChange(paste);
                                          e.preventDefault();
                                        }}
                                      />
                                    ))}
                                  </div>
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        )}
                        <Button
                          type="submit"
                          className="w-full"
                          disabled={loadingLogin}
                        >
                          {loadingLogin
                            ? otpSent
                              ? "Logging in..."
                              : "Sending OTP..."
                            : otpSent
                            ? "Login"
                            : "Send OTP"}
                        </Button>
                      </form>
                    </Form>
                  </TabsContent>
                </Tabs>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
        {/* Register Modal */}
        <AnimatePresence>
          {showRegister && (
            <motion.div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
              onClick={() => setShowRegister(false)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: "easeInOut" }}
            >
              <motion.div
                className="bg-card-glass/90 rounded-2xl shadow-2xl w-full max-w-md md:p-10 p-4 flex flex-col gap-6 relative max-w-sm mx-2 border border-border backdrop-blur-2xl"
                style={{ boxShadow: "0 8px 32px 0 rgba(31, 38, 135, 0.37)" }}
                onClick={(e) => e.stopPropagation()}
                initial={{ y: 64, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 64, opacity: 0 }}
                transition={{ duration: 0.22, ease: "easeInOut" }}
              >
                <button
                  className="absolute right-4 top-4 text-muted-foreground hover:text-foreground bg-black/30 rounded-full p-2 transition-colors focus:outline-none focus:ring-2 focus:ring-primary"
                  style={{ boxShadow: "0 2px 8px 0 rgba(0,0,0,0.12)" }}
                  onClick={() => setShowRegister(false)}
                  aria-label="Close register modal"
                >
                  <X className="w-7 h-7" />
                </button>
                <h2 className="text-2xl font-bold text-center text-white mb-2">
                  Register
                </h2>
                <Form {...registerForm}>
                  <form
                    onSubmit={registerForm.handleSubmit(onRegister)}
                    className="space-y-6"
                  >
                    <FormField
                      control={registerForm.control}
                      name="name"
                      rules={{ required: "Name is required" }}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Name</FormLabel>
                          <FormControl>
                            <Input placeholder="Your Name" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={registerForm.control}
                      name="email"
                      rules={{ required: "Email is required" }}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Email</FormLabel>
                          <FormControl>
                            <Input
                              type="email"
                              autoComplete="email"
                              placeholder="Email"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={registerForm.control}
                      name="password"
                      rules={{ required: "Password is required" }}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Password</FormLabel>
                          <FormControl>
                            <div className="relative">
                              <Input
                                type={
                                  showRegisterPassword ? "text" : "password"
                                }
                                autoComplete="new-password"
                                placeholder="Password"
                                {...field}
                              />
                              <button
                                type="button"
                                tabIndex={-1}
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                onClick={() =>
                                  setShowRegisterPassword((v) => !v)
                                }
                                aria-label={
                                  showRegisterPassword
                                    ? "Hide password"
                                    : "Show password"
                                }
                              >
                                {showRegisterPassword ? (
                                  <EyeOff className="w-5 h-5" />
                                ) : (
                                  <Eye className="w-5 h-5" />
                                )}
                              </button>
                            </div>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={registerForm.control}
                      name="confirmPassword"
                      rules={{ required: "Please confirm your password" }}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Confirm Password</FormLabel>
                          <FormControl>
                            <div className="relative">
                              <Input
                                type={
                                  showRegisterConfirmPassword
                                    ? "text"
                                    : "password"
                                }
                                autoComplete="new-password"
                                placeholder="Confirm Password"
                                {...field}
                              />
                              <button
                                type="button"
                                tabIndex={-1}
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                onClick={() =>
                                  setShowRegisterConfirmPassword((v) => !v)
                                }
                                aria-label={
                                  showRegisterConfirmPassword
                                    ? "Hide password"
                                    : "Show password"
                                }
                              >
                                {showRegisterConfirmPassword ? (
                                  <EyeOff className="w-5 h-5" />
                                ) : (
                                  <Eye className="w-5 h-5" />
                                )}
                              </button>
                            </div>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    {/* Remove FormField for 'authLevel' and render button group directly */}
                    <FormItem>
                      <FormLabel>Role</FormLabel>
                      <FormControl>
                        <div className="flex items-center gap-2 mb-2">
                          <Button
                            type="button"
                            variant={isAdmin ? "outline" : "default"}
                            size="sm"
                            className={isAdmin ? "opacity-60" : ""}
                            onClick={() => setIsAdmin(false)}
                          >
                            User
                          </Button>
                          <Button
                            type="button"
                            variant={!isAdmin ? "outline" : "default"}
                            size="sm"
                            className={!isAdmin ? "opacity-60" : ""}
                            onClick={() => setIsAdmin(true)}
                          >
                            Admin
                          </Button>
                        </div>
                      </FormControl>
                    </FormItem>
                    <Button
                      type="submit"
                      className="w-full"
                      disabled={loadingRegister}
                    >
                      {loadingRegister ? "Registering..." : "Register"}
                    </Button>
                  </form>
                </Form>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}

// AnimatedBlob is a React component for animating SVG blobs
function AnimatedBlob({
  id,
  cx,
  cy,
  r,
  fill,
}: {
  id: string;
  cx: number;
  cy: number;
  r: number;
  fill: string;
}) {
  // Animate the blob using a simple sine wave for organic movement
  const [t, setT] = useState(0);
  useEffect(() => {
    let frame: number;
    const animate = () => {
      setT(performance.now() / 1000);
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, []);
  // Generate a blob path with some animated control points
  const points = 8;
  const step = (2 * Math.PI) / points;
  const path = Array.from({ length: points }, (_, i) => {
    const angle = i * step;
    const rad =
      r *
      (0.92 + 0.08 * Math.sin(t * 0.7 + i * 1.3 + (id === "blob2" ? 1 : 0)));
    return [cx + rad * Math.cos(angle), cy + rad * Math.sin(angle)];
  });
  // Create a smooth path string
  const d =
    path
      .map((p, i) =>
        i === 0 ? `M${p[0]},${p[1]}` : `Q${cx},${cy} ${p[0]},${p[1]}`
      )
      .join(" ") + " Z";
  return <path d={d} fill={fill} style={{ transition: "d 0.2s" }} />;
}
