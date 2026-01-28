"""CSV and Excel document parsers."""
import asyncio
from functools import partial
from io import BytesIO, StringIO

from app.infrastructure.parsers.factory import ParsedContent


class CSVParser:
    """Parser for CSV documents using pandas."""

    async def parse(self, content: bytes) -> ParsedContent:
        """Parse CSV content and extract text."""
        loop = asyncio.get_event_loop()
        return await loop.run_in_executor(
            None,
            partial(self._parse_sync, content),
        )

    def _parse_sync(self, content: bytes) -> ParsedContent:
        """Synchronous CSV parsing."""
        import pandas as pd

        # Try to detect encoding
        try:
            text = content.decode("utf-8")
        except UnicodeDecodeError:
            text = content.decode("latin-1")

        df = pd.read_csv(StringIO(text))

        metadata = {
            "row_count": len(df),
            "column_count": len(df.columns),
            "columns": df.columns.tolist(),
        }

        # Convert to text representation
        # For RAG, we want row-based chunks
        rows_as_text = []
        columns = df.columns.tolist()

        # Add header description
        rows_as_text.append(f"Columns: {', '.join(columns)}")

        # Convert each row to a readable format
        for idx, row in df.iterrows():
            row_parts = []
            for col in columns:
                value = row[col]
                if pd.notna(value):
                    row_parts.append(f"{col}: {value}")
            rows_as_text.append(f"Row {idx + 1}: {'; '.join(row_parts)}")

        full_text = "\n".join(rows_as_text)

        # Store table data for structured access
        tables = [df.to_dict(orient="records")]

        return ParsedContent(
            text=full_text,
            metadata=metadata,
            tables=tables,
        )


class ExcelParser:
    """Parser for Excel documents using pandas."""

    async def parse(self, content: bytes) -> ParsedContent:
        """Parse Excel content and extract text."""
        loop = asyncio.get_event_loop()
        return await loop.run_in_executor(
            None,
            partial(self._parse_sync, content),
        )

    def _parse_sync(self, content: bytes) -> ParsedContent:
        """Synchronous Excel parsing."""
        import pandas as pd

        # Read all sheets
        excel_file = pd.ExcelFile(BytesIO(content))
        sheet_names = excel_file.sheet_names

        all_text_parts = []
        all_tables = []
        total_rows = 0
        total_columns = 0

        for sheet_name in sheet_names:
            df = pd.read_excel(excel_file, sheet_name=sheet_name)

            total_rows += len(df)
            total_columns = max(total_columns, len(df.columns))

            # Add sheet header
            all_text_parts.append(f"\n=== Sheet: {sheet_name} ===")
            all_text_parts.append(f"Columns: {', '.join(df.columns.tolist())}")

            # Convert rows to text
            columns = df.columns.tolist()
            for idx, row in df.iterrows():
                row_parts = []
                for col in columns:
                    value = row[col]
                    if pd.notna(value):
                        row_parts.append(f"{col}: {value}")
                all_text_parts.append(f"Row {idx + 1}: {'; '.join(row_parts)}")

            # Store table data
            all_tables.append({
                "sheet": sheet_name,
                "data": df.to_dict(orient="records"),
            })

        metadata = {
            "sheet_count": len(sheet_names),
            "sheets": sheet_names,
            "total_rows": total_rows,
            "max_columns": total_columns,
        }

        full_text = "\n".join(all_text_parts)

        return ParsedContent(
            text=full_text,
            metadata=metadata,
            tables=all_tables,
        )
