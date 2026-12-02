import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../components/ui/card";

function legal(title: string, sections: [string, string][]) {
  return (
    <div className="mx-auto max-w-3xl p-6">
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <p className="text-sm text-muted-foreground">
            Last updated: April 2026
          </p>
        </CardHeader>
        <CardContent className="grid gap-4">
          {sections.map(([heading, body]) => (
            <div key={heading}>
              <h2 className="font-semibold">{heading}</h2>
              <p>{body}</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export const privacy = legal("Privacy Policy", [
  [
    "1. Self-Hosted by Design",
    "Yaba runs entirely on your own server. Your financial data never leaves your infrastructure. We have no servers, no cloud storage, and no access to anything you enter into Yaba.",
  ],
  [
    "2. No Data Sharing",
    "We do not collect, sell, rent, or share your personal information or financial data with any third party — ever. There are no analytics, no telemetry, and no tracking of any kind built into Yaba.",
  ],
  [
    "3. Data You Enter",
    "All data you enter — budgets, transactions, payment methods — is stored in your own database. You own your data entirely. Deleting your instance permanently removes all of it.",
  ],
  [
    "4. Authentication",
    "Credentials are stored in your own database and are never transmitted to any external service. Use a strong password and secure your server accordingly.",
  ],
  [
    "5. Changes to This Policy",
    "If this policy changes, the updated version will be available at this URL. We will not make changes that affect how your data is handled without updating this document.",
  ],
]);

export const terms = legal("Terms of Service", [
  [
    "1. About Yaba",
    "Yaba is a self-hosted personal finance tool for tracking budgets, transactions, and payment methods. You run Yaba on your own infrastructure — no one else has access to your data or your instance.",
  ],
  [
    "2. Your Responsibilities",
    "You are responsible for maintaining your own server, keeping your software up to date, and securing access to your instance. Do not share your credentials with others.",
  ],
  [
    "3. Acceptable Use",
    "Yaba is intended for personal finance management. Use it to track your own finances. Do not use it to process data you are not authorized to handle.",
  ],
  [
    "4. Changes to These Terms",
    "These terms may be updated from time to time. Continued use of Yaba after changes constitutes acceptance of the updated terms.",
  ],
  [
    "5. Provided As-Is",
    "Yaba is provided as-is, without warranty of any kind. Use it at your own risk. You are responsible for your data, your server, and any consequences of using the software.",
  ],
]);
