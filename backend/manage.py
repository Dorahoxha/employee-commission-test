"""Local training administrator commands. Never expose these to employees."""
import argparse
from commission_service import process_period, settle_training_invoice

parser = argparse.ArgumentParser()
commands = parser.add_subparsers(dest="action", required=True)
process = commands.add_parser("process")
process.add_argument("period")
process.add_argument("--employee", type=int, default=1)
commands.add_parser("settle-demo")
args = parser.parse_args()

if args.action == "process":
    print("New commission snapshots:", process_period(args.employee, args.period))
else:
    print("Payment added." if settle_training_invoice() else "Payment already exists.")
