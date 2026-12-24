import { z } from "zod";

export const customerSchema = z
  .object({
    firstName: z
      .string()
      .trim()
      .min(2, "First name must be at least 2 characters.")
      .max(50, "First name cannot exceed 50 characters."),

    lastName: z
      .string()
      .trim()
      .min(2, "Last name must be at least 2 characters.")
      .max(50, "Last name cannot exceed 50 characters."),

    email: z
      .string()
      .trim()
      .email("Please enter a valid email address.")
      .max(254)
      .transform((value) => value.toLowerCase()),

    phone: z
      .string()
      .trim()
      .min(7, "Phone number is too short.")
      .max(20, "Phone number is too long.")
      .regex(
        /^\+[1-9]\d{6,14}$/,
        "Phone number must use international format, such as +14165550123."
      ),

    type: z.enum(["INDIVIDUAL", "CORPORATE"]).default("INDIVIDUAL"),

    companyName: z.string().trim().max(150).optional(),

    billingAddress: z.string().trim().max(300).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.type === "CORPORATE" && !data.companyName) {
      ctx.addIssue({
        code: "custom",
        path: ["companyName"],
        message: "Company name is required for corporate customers.",
      });
    }
  });

export type CreateCustomerInput = z.infer<typeof customerSchema>;