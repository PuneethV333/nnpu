export const tabs: AppTab[] = [
  {
    name: "home",
    title: "Home",
    icon: "home-outline",
    roles: ["Student", "Teacher", "Admin"],
  },
  {
    name: "attendance",
    title: "Attendance",
    icon: "calendar-outline",
    roles: ["Student", "Teacher", "Admin"],
  },
  {
    name: "classes",
    title: "Classes",
    icon: "school-outline",
    roles: ["Teacher"],
  },
  {
    name: "school",
    title: "College",
    icon: "business-outline",
    roles: ["Admin"],
  },
  {
    name: "marks",
    title: "Marks",
    icon: "bar-chart-outline",
    roles: ["Student", "Teacher"],
  },
  {
    name: "fees",
    title: "Fees",
    icon: "wallet-outline",
    roles: ["Student", "Admin"],
  },
  {
    name: "library",
    title: "Library",
    icon: "library-outline",
    // Teachers reach the library desk from their Profile page instead of
    // taking a bottom-tab slot; students keep the borrower tab.
    roles: ["Student", "Admin"],
  },
  {
    name: "profile",
    title: "Profile",
    icon: "person-circle-outline",
    roles: ["Student", "Teacher", "Admin"],
  },
];