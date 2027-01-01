# Security

Word files often come from strangers, so a file that crashes blood-docx, hangs it or makes it use far more memory than the limits in the README is a security bug.

Report it in private: open the repository's **Security** tab and choose **Report a vulnerability**. Attach the file, or the script that makes it. Please don't open a public issue for it.

Only the latest release gets fixes.

The HTML output is not sanitized. A link in a document can point at `javascript:`, and that is expected. Run the HTML through a sanitizer before you show it on a page.
